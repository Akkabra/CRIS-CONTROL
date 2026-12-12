import {
  generateVAPIDKeys,
  sendNotification,
  setVapidDetails,
  type PushSubscription,
} from 'web-push';
import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  careActivities,
  children,
  doseLogs,
  familyGroups,
  familyMembers,
  medications,
  medicationSchedules,
  notificationLogs,
  notificationSubscriptions,
  profiles,
  systemConfig,
} from '../db/schema.ts';
import { getZonedParts, minutesBetweenLocalSlots } from './time.ts';
import { broadcastToFamily } from './realtime.ts';

let cachedVapid: { publicKey: string; privateKey: string; subject: string } | null = null;

export async function getVapidKeys() {
  if (cachedVapid) return cachedVapid;

  const envPub = process.env['VAPID_PUBLIC_KEY']?.trim();
  const envPriv = process.env['VAPID_PRIVATE_KEY']?.trim();
  const subject = process.env['VAPID_SUBJECT']?.trim() || 'mailto:cuidadores@criscontrol.app';

  if (envPub && envPriv) {
    cachedVapid = { publicKey: envPub, privateKey: envPriv, subject };
    setVapidDetails(subject, envPub, envPriv);
    return cachedVapid;
  }

  const existing = await db
    .select()
    .from(systemConfig)
    .where(eq(systemConfig.key, 'vapid_keys'))
    .limit(1);

  if (existing[0]) {
    const parsed = JSON.parse(existing[0].value) as { publicKey: string; privateKey: string };
    cachedVapid = { publicKey: parsed.publicKey, privateKey: parsed.privateKey, subject };
    setVapidDetails(subject, parsed.publicKey, parsed.privateKey);
    return cachedVapid;
  }

  const generated = generateVAPIDKeys();
  await db
    .insert(systemConfig)
    .values({
      key: 'vapid_keys',
      value: JSON.stringify(generated),
    })
    .onConflictDoNothing();

  const reloaded = await db
    .select()
    .from(systemConfig)
    .where(eq(systemConfig.key, 'vapid_keys'))
    .limit(1);

  const finalKeys = reloaded[0]
    ? (JSON.parse(reloaded[0].value) as { publicKey: string; privateKey: string })
    : generated;

  cachedVapid = { publicKey: finalKeys.publicKey, privateKey: finalKeys.privateKey, subject };
  setVapidDetails(subject, finalKeys.publicKey, finalKeys.privateKey);
  return cachedVapid;
}

export async function cancelPendingMedicationNotifications(medicationId: number, scheduledAt: string) {
  try {
    await db
      .update(notificationLogs)
      .set({ status: 'cancelled' })
      .where(
        and(
          eq(notificationLogs.medicationId, medicationId),
          eq(notificationLogs.scheduledAt, scheduledAt),
          eq(notificationLogs.status, 'pending'),
        ),
      );
  } catch (error) {
    console.error('Error cancelling pending notifications:', error);
  }
}

export async function sendWebPushToUser(
  userId: number,
  payload: { title: string; body: string; tag: string; url?: string },
): Promise<boolean> {
  const subs = await db
    .select()
    .from(notificationSubscriptions)
    .where(and(eq(notificationSubscriptions.userId, userId), eq(notificationSubscriptions.active, true)));

  if (subs.length === 0) return false;
  await getVapidKeys();

  let anySuccess = false;
  for (const sub of subs) {
    try {
      const subscriptionObj = JSON.parse(sub.subscriptionData) as PushSubscription;
      await sendNotification(subscriptionObj, JSON.stringify(payload));
      anySuccess = true;
    } catch (err: unknown) {
      const statusCode =
        typeof err === 'object' && err !== null && 'statusCode' in err
          ? (err as { statusCode?: number }).statusCode
          : undefined;
      if (statusCode === 404 || statusCode === 410) {
        await db
          .update(notificationSubscriptions)
          .set({ active: false })
          .where(eq(notificationSubscriptions.id, sub.id));
      } else {
        console.error('Push send error:', err);
      }
    }
  }
  return anySuccess;
}

export async function sendTestPushNotification(userId: number, childName = 'Cristopher') {
  const pushed = await sendWebPushToUser(userId, {
    title: `💊 Alerta instantánea · ${childName}`,
    body: `Así recibirán papá y mamá las alertas de medicamentos y curaciones de ${childName} en este navegador.`,
    tag: `test-push-${Date.now()}`,
    url: '/?panel=notificaciones',
  });
  return { pushed };
}

function buildMedicationNotificationText(medName: string, dose: string, unit: string, isOverdue: boolean) {
  const lower = medName.toLowerCase();
  if (isOverdue) {
    return {
      title: `Recordatorio pendiente: ${medName}`,
      body: `💙 Recordatorio para Cristopher.\nMedicamento: ${medName}.\nDosis: ${dose} ${unit}.\n\nRecuerda registrar la administración si ya se aplicó.`,
    };
  }
  if (lower.includes('advil')) {
    return {
      title: `Recordatorio para Cristopher · ${medName}`,
      body: `💙 Recordatorio para Cristopher.\n\nMedicamento: ${medName}.\nDosis: ${dose} ${unit}.\n\nRecuerda registrar la administración.`,
    };
  }
  return {
    title: `¡Hora de cuidar a Cris! · ${medName}`,
    body: `💙 ¡Hora de cuidar a Cris!\n\nMedicamento: ${medName}.\nDosis: ${dose} ${unit}.\n\nEs momento de administrar el medicamento según el horario establecido.`,
  };
}

export async function runReminderSweep() {
  try {
    const now = new Date();
    const groups = await db.select().from(familyGroups);

    for (const group of groups) {
      const zonedNow = getZonedParts(now, group.timezone);
      const members = await db
        .select({
          profile: profiles,
          role: familyMembers.role,
        })
        .from(familyMembers)
        .innerJoin(profiles, eq(familyMembers.userId, profiles.id))
        .where(eq(familyMembers.familyGroupId, group.id));

      if (members.length === 0) continue;

      const groupChildren = await db
        .select()
        .from(children)
        .where(eq(children.familyGroupId, group.id));

      for (const child of groupChildren) {
        // 1. Medication due & overdue reminders
        const activeMeds = await db
          .select()
          .from(medications)
          .where(
            and(
              eq(medications.childId, child.id),
              eq(medications.active, true),
              eq(medications.confirmedByParents, true),
            ),
          );

        for (const med of activeMeds) {
          if (zonedNow.dateStr < med.startDate || zonedNow.dateStr > med.endDate) continue;

          const schedules = await db
            .select()
            .from(medicationSchedules)
            .where(and(eq(medicationSchedules.medicationId, med.id), eq(medicationSchedules.active, true)));

          for (const sched of schedules) {
            const slotIso = `${zonedNow.dateStr}T${sched.scheduledTime}`;
            const minutesPast = minutesBetweenLocalSlots(slotIso, zonedNow.isoLocal);

            // Check if dose is already logged
            const [existingDose] = await db
              .select()
              .from(doseLogs)
              .where(and(eq(doseLogs.medicationId, med.id), eq(doseLogs.scheduledAt, slotIso)))
              .limit(1);

            if (existingDose) continue;

            // Due reminder window: 0 to 10 minutes after scheduled time
            if (minutesPast >= 0 && minutesPast <= 10) {
              for (const member of members) {
                if (!member.profile.notificationsEnabled || !member.profile.medNotificationsEnabled) {
                  continue;
                }

                const [alreadySent] = await db
                  .select()
                  .from(notificationLogs)
                  .where(
                    and(
                      eq(notificationLogs.userId, member.profile.id),
                      eq(notificationLogs.medicationId, med.id),
                      eq(notificationLogs.scheduledAt, slotIso),
                      eq(notificationLogs.reminderType, 'due'),
                    ),
                  )
                  .limit(1);

                if (alreadySent) continue;

                const msg = buildMedicationNotificationText(med.name, med.dose, med.unit, false);
                const pushed = await sendWebPushToUser(member.profile.id, {
                  ...msg,
                  tag: `med-due-${med.id}-${slotIso}`,
                  url: '/',
                });

                await db.insert(notificationLogs).values({
                  userId: member.profile.id,
                  medicationId: med.id,
                  reminderType: 'due',
                  scheduledAt: slotIso,
                  sentAt: now,
                  status: pushed ? 'sent' : 'pending',
                });

                broadcastToFamily(group.id, 'reminder:alert', {
                  kind: 'medication_due',
                  medicationName: med.name,
                  dose: `${med.dose} ${med.unit}`,
                  scheduledAt: slotIso,
                  title: msg.title,
                  body: msg.body,
                });
              }
            }

            // Overdue reminder window
            for (const member of members) {
              if (!member.profile.notificationsEnabled || !member.profile.medNotificationsEnabled) {
                continue;
              }
              const overdueDelay = Math.max(5, member.profile.overdueReminderMinutes || 15);
              if (minutesPast >= overdueDelay && minutesPast <= overdueDelay + 45) {
                const [alreadyOverdue] = await db
                  .select()
                  .from(notificationLogs)
                  .where(
                    and(
                      eq(notificationLogs.userId, member.profile.id),
                      eq(notificationLogs.medicationId, med.id),
                      eq(notificationLogs.scheduledAt, slotIso),
                      eq(notificationLogs.reminderType, 'overdue'),
                    ),
                  )
                  .limit(1);

                if (alreadyOverdue) continue;

                const msg = buildMedicationNotificationText(med.name, med.dose, med.unit, true);
                const pushed = await sendWebPushToUser(member.profile.id, {
                  ...msg,
                  tag: `med-overdue-${med.id}-${slotIso}`,
                  url: '/',
                });

                await db.insert(notificationLogs).values({
                  userId: member.profile.id,
                  medicationId: med.id,
                  reminderType: 'overdue',
                  scheduledAt: slotIso,
                  sentAt: now,
                  status: pushed ? 'sent' : 'pending',
                });

                broadcastToFamily(group.id, 'reminder:alert', {
                  kind: 'medication_overdue',
                  medicationName: med.name,
                  dose: `${med.dose} ${med.unit}`,
                  scheduledAt: slotIso,
                  title: msg.title,
                  body: msg.body,
                });
              }
            }
          }
        }

        // 2. Care activity (curación) reminder on due date at >= 08:00 local time
        const activities = await db
          .select()
          .from(careActivities)
          .where(and(eq(careActivities.childId, child.id), eq(careActivities.active, true)));

        for (const act of activities) {
          if (act.nextDueDate <= zonedNow.dateStr) {
            const slotKey = `${zonedNow.dateStr}Tcare`;
            for (const member of members) {
              if (!member.profile.notificationsEnabled || !member.profile.careNotificationsEnabled) {
                continue;
              }
              const preferredHour = Math.max(6, Math.min(21, member.profile.careReminderHour ?? 8));
              if (zonedNow.hour < preferredHour) continue;
              const [alreadySent] = await db
                .select()
                .from(notificationLogs)
                .where(
                  and(
                    eq(notificationLogs.userId, member.profile.id),
                    eq(notificationLogs.careActivityId, act.id),
                    eq(notificationLogs.scheduledAt, slotKey),
                    eq(notificationLogs.reminderType, 'care'),
                  ),
                )
                .limit(1);

              if (alreadySent) continue;

              const title = `Hoy toca cuidar la herida de ${child.name.split(' ')[0]}`;
              const body = `💙 Hoy toca cuidar la herida de Cris.\n\nRecuerda realizar la limpieza y el cambio de vendaje según las indicaciones médicas.`;
              const pushed = await sendWebPushToUser(member.profile.id, {
                title,
                body,
                tag: `care-due-${act.id}-${zonedNow.dateStr}`,
                url: '/',
              });

              await db.insert(notificationLogs).values({
                userId: member.profile.id,
                careActivityId: act.id,
                reminderType: 'care',
                scheduledAt: slotKey,
                sentAt: now,
                status: pushed ? 'sent' : 'pending',
              });

              broadcastToFamily(group.id, 'reminder:alert', {
                kind: 'care_due',
                title,
                body,
              });
            }
          }
        }
      }
    }
  } catch (error) {
    console.error('Reminder sweep error:', error);
  }
}
