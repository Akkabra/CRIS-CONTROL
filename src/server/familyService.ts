import crypto from 'crypto';
import { and, desc, eq, gt, inArray, isNull, or } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  auditLogs,
  careActivities,
  careLogs,
  children,
  doseLogs,
  familyGroups,
  familyInvitations,
  familyMembers,
  medications,
  medicationSchedules,
  notificationLogs,
  notificationSubscriptions,
  profiles,
  woundPhotoBlobs,
  woundPhotos,
} from '../db/schema.ts';
import { signPhotoUrl } from './photoSigning.ts';
import { addDaysToYmd, getZonedParts, isValidTimeZone } from './time.ts';
import {
  cancelPendingMedicationNotifications,
  sendWebPushToUser,
} from './push.ts';
import { broadcastToFamily } from './realtime.ts';

export class ServiceError extends Error {
  statusCode: number;
  details?: Record<string, unknown>;
  constructor(message: string, statusCode = 400, details?: Record<string, unknown>) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

export async function getOrCreateProfile(uid: string, email: string, fullName?: string) {
  try {
    const cleanName = fullName?.trim() || email.split('@')[0] || 'Cuidador';
    const existing = await db.select().from(profiles).where(eq(profiles.uid, uid)).limit(1);
    if (existing[0]) {
      const [updated] = await db
        .update(profiles)
        .set({ email })
        .where(eq(profiles.id, existing[0].id))
        .returning();
      return updated!;
    }
    const [inserted] = await db
      .insert(profiles)
      .values({ uid, email, fullName: cleanName })
      .onConflictDoUpdate({
        target: profiles.uid,
        set: { email },
      })
      .returning();
    return inserted!;
  } catch (error) {
    console.error('getOrCreateProfile failed:', error);
    throw new ServiceError('No pudimos sincronizar tu perfil. Intenta nuevamente.', 500);
  }
}

async function requireFamilyMembership(profileId: number) {
  const [membership] = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.userId, profileId))
    .limit(1);

  if (!membership) {
    throw new ServiceError('Aún no perteneces a un espacio familiar.', 403);
  }

  const [group] = await db
    .select()
    .from(familyGroups)
    .where(eq(familyGroups.id, membership.familyGroupId))
    .limit(1);

  if (!group) {
    throw new ServiceError('Espacio familiar no encontrado.', 404);
  }

  return { membership, group };
}

export async function getBootstrapState(uid: string, email: string, fullName?: string) {
  const profile = await getOrCreateProfile(uid, email, fullName);
  const [membership] = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.userId, profile.id))
    .limit(1);

  if (!membership) {
    const cleanEmail = profile.email.trim().toLowerCase();
    const pendingInvitations = cleanEmail
      ? await db
          .select({
            id: familyInvitations.id,
            token: familyInvitations.token,
            shortCode: familyInvitations.shortCode,
            invitedRole: familyInvitations.invitedRole,
            familyName: familyGroups.name,
            childName: children.name,
            invitedByName: profiles.fullName,
            expiresAt: familyInvitations.expiresAt,
          })
          .from(familyInvitations)
          .innerJoin(familyGroups, eq(familyInvitations.familyGroupId, familyGroups.id))
          .innerJoin(children, eq(children.familyGroupId, familyGroups.id))
          .innerJoin(profiles, eq(familyInvitations.createdBy, profiles.id))
          .where(
            and(
              eq(familyInvitations.invitedEmail, cleanEmail),
              isNull(familyInvitations.acceptedBy),
              gt(familyInvitations.expiresAt, new Date()),
            ),
          )
          .orderBy(desc(familyInvitations.createdAt))
      : [];

    return {
      profile,
      family: null,
      pendingInvitations,
    };
  }

  const [group] = await db
    .select()
    .from(familyGroups)
    .where(eq(familyGroups.id, membership.familyGroupId))
    .limit(1);

  if (!group) {
    return { profile, family: null };
  }

  const membersRaw = await db
    .select({
      id: familyMembers.id,
      userId: profiles.id,
      fullName: profiles.fullName,
      email: profiles.email,
      role: familyMembers.role,
      notificationsEnabled: profiles.notificationsEnabled,
      createdAt: familyMembers.createdAt,
    })
    .from(familyMembers)
    .innerJoin(profiles, eq(familyMembers.userId, profiles.id))
    .where(eq(familyMembers.familyGroupId, group.id));

  const memberIds = membersRaw.map((m) => m.userId);
  const activeMemberSubs =
    memberIds.length > 0
      ? await db
          .select({ userId: notificationSubscriptions.userId })
          .from(notificationSubscriptions)
          .where(
            and(
              inArray(notificationSubscriptions.userId, memberIds),
              eq(notificationSubscriptions.active, true),
            ),
          )
      : [];
  const activePushUserIds = new Set(activeMemberSubs.map((s) => s.userId));
  const members = membersRaw.map((m) => ({
    ...m,
    hasPushSubscription: activePushUserIds.has(m.userId),
  }));

  const [child] = await db
    .select()
    .from(children)
    .where(eq(children.familyGroupId, group.id))
    .limit(1);

  if (!child) {
    return { profile, family: null };
  }

  const meds = await db
    .select()
    .from(medications)
    .where(eq(medications.childId, child.id))
    .orderBy(medications.id);

  const medIds = meds.map((m) => m.id);
  const schedules =
    medIds.length > 0
      ? await db
          .select()
          .from(medicationSchedules)
          .where(inArray(medicationSchedules.medicationId, medIds))
          .orderBy(medicationSchedules.scheduledTime)
      : [];

  const logs =
    medIds.length > 0
      ? await db
          .select({
            id: doseLogs.id,
            medicationId: doseLogs.medicationId,
            scheduledAt: doseLogs.scheduledAt,
            administeredAt: doseLogs.administeredAt,
            administeredBy: doseLogs.administeredBy,
            administeredByName: profiles.fullName,
            status: doseLogs.status,
            notes: doseLogs.notes,
            correctionNote: doseLogs.correctionNote,
            createdAt: doseLogs.createdAt,
          })
          .from(doseLogs)
          .innerJoin(profiles, eq(doseLogs.administeredBy, profiles.id))
          .where(inArray(doseLogs.medicationId, medIds))
          .orderBy(desc(doseLogs.createdAt))
      : [];

  const activities = await db
    .select()
    .from(careActivities)
    .where(eq(careActivities.childId, child.id))
    .orderBy(careActivities.id);

  const actIds = activities.map((a) => a.id);
  const careHistory =
    actIds.length > 0
      ? await db
          .select({
            id: careLogs.id,
            careActivityId: careLogs.careActivityId,
            completedAt: careLogs.completedAt,
            completedBy: careLogs.completedBy,
            completedByName: profiles.fullName,
            observations: careLogs.observations,
            createdAt: careLogs.createdAt,
          })
          .from(careLogs)
          .innerJoin(profiles, eq(careLogs.completedBy, profiles.id))
          .where(inArray(careLogs.careActivityId, actIds))
          .orderBy(desc(careLogs.completedAt))
      : [];

  const photosRaw = await db
    .select({
      id: woundPhotos.id,
      childId: woundPhotos.childId,
      careLogId: woundPhotos.careLogId,
      photoKind: woundPhotos.photoKind,
      isLocked: woundPhotos.isLocked,
      mimeType: woundPhotos.mimeType,
      capturedAt: woundPhotos.capturedAt,
      uploadedAt: woundPhotos.uploadedAt,
      uploadedBy: woundPhotos.uploadedBy,
      uploadedByName: profiles.fullName,
      notes: woundPhotos.notes,
    })
    .from(woundPhotos)
    .innerJoin(profiles, eq(woundPhotos.uploadedBy, profiles.id))
    .where(eq(woundPhotos.childId, child.id))
    .orderBy(desc(woundPhotos.capturedAt));

  const photos = photosRaw.map((p) => ({
    ...p,
    signedUrl: signPhotoUrl(p.id, 900),
  }));

  const history = await db
    .select({
      id: auditLogs.id,
      userId: auditLogs.userId,
      userName: profiles.fullName,
      action: auditLogs.action,
      entityType: auditLogs.entityType,
      entityId: auditLogs.entityId,
      description: auditLogs.description,
      metadata: auditLogs.metadata,
      createdAt: auditLogs.createdAt,
    })
    .from(auditLogs)
    .innerJoin(profiles, eq(auditLogs.userId, profiles.id))
    .where(eq(auditLogs.familyGroupId, group.id))
    .orderBy(desc(auditLogs.createdAt))
    .limit(200);

  const invitations = await db
    .select()
    .from(familyInvitations)
    .where(eq(familyInvitations.familyGroupId, group.id))
    .orderBy(desc(familyInvitations.createdAt))
    .limit(10);

  const notifLogs = await db
    .select()
    .from(notificationLogs)
    .where(eq(notificationLogs.userId, profile.id))
    .orderBy(desc(notificationLogs.id))
    .limit(30);

  const myPushSubs = await db
    .select({ id: notificationSubscriptions.id, endpoint: notificationSubscriptions.endpoint })
    .from(notificationSubscriptions)
    .where(
      and(
        eq(notificationSubscriptions.userId, profile.id),
        eq(notificationSubscriptions.active, true),
      ),
    );

  return {
    profile,
    family: {
      group,
      myRole: membership.role,
      members,
      child,
      medications: meds.map((m) => ({
        ...m,
        schedules: schedules.filter((s) => s.medicationId === m.id),
      })),
      doseLogs: logs,
      careActivities: activities,
      careLogs: careHistory,
      woundPhotos: photos,
      auditLogs: history,
      invitations,
      notificationLogs: notifLogs,
      hasPushSubscription: myPushSubs.length > 0,
    },
  };
}

export async function createFamilySpace(params: {
  profileId: number;
  fullName: string;
  role: 'papa' | 'mama';
  childName: string;
  childBirthDate?: string;
  treatmentStartDate?: string;
  timezone?: string;
}) {
  const existingMembership = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.userId, params.profileId))
    .limit(1);

  if (existingMembership[0]) {
    throw new ServiceError('Ya perteneces a un espacio familiar.', 400);
  }

  const tz = params.timezone && isValidTimeZone(params.timezone) ? params.timezone : 'America/Bogota';
  const todayYmd = getZonedParts(new Date(), tz).dateStr;
  const startYmd = params.treatmentStartDate || todayYmd;
  const cleanChildName = params.childName.trim() || 'Cristopher';

  const result = await db.transaction(async (tx) => {
    await tx
      .update(profiles)
      .set({ fullName: params.fullName.trim() })
      .where(eq(profiles.id, params.profileId));

    const [group] = await tx
      .insert(familyGroups)
      .values({
        name: `Cuidado de ${cleanChildName}`,
        timezone: tz,
        treatmentStartDate: startYmd,
      })
      .returning();

    await tx.insert(familyMembers).values({
      familyGroupId: group!.id,
      userId: params.profileId,
      role: params.role,
    });

    const [child] = await tx
      .insert(children)
      .values({
        familyGroupId: group!.id,
        name: cleanChildName,
        birthDate: params.childBirthDate || null,
      })
      .returning();

    // Pre-populate transcribed prescriptions (unconfirmed until parents set exact times & confirm)
    await tx.insert(medications).values([
      {
        childId: child!.id,
        name: 'Cefalexina',
        presentation: 'Jarabe',
        dose: '2.5',
        unit: 'ml',
        frequency: 2,
        durationDays: 7,
        startDate: startYmd,
        endDate: addDaysToYmd(startYmd, 6),
        instructions: 'Confirmar horarios exactos de la fórmula médica antes de activar.',
        confirmedByParents: false,
        active: false,
      },
      {
        childId: child!.id,
        name: 'Advil Children',
        presentation: 'Suspensión oral',
        dose: '3',
        unit: 'ml',
        frequency: 3,
        durationDays: 3,
        startDate: startYmd,
        endDate: addDaysToYmd(startYmd, 2),
        instructions: 'Confirmar horarios exactos de la fórmula médica antes de activar.',
        confirmedByParents: false,
        active: false,
      },
    ]);

    await tx.insert(careActivities).values({
      childId: child!.id,
      activityType: 'Limpieza de herida y cambio de vendaje',
      frequencyDays: 4,
      startDate: startYmd,
      nextDueDate: addDaysToYmd(startYmd, 4),
      active: true,
    });

    await tx.insert(auditLogs).values({
      familyGroupId: group!.id,
      userId: params.profileId,
      action: 'family_created',
      entityType: 'family_group',
      entityId: group!.id,
      description: `${params.fullName.trim()} creó el espacio familiar para cuidar a ${cleanChildName}.`,
    });

    return group!;
  });

  return result;
}

function generateShortCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) {
    out += alphabet[bytes[i]! % alphabet.length];
  }
  return out;
}

export async function createInvitation(
  profileId: number,
  invitedRole: 'papa' | 'mama' | 'cuidador',
  invitedEmail?: string,
) {
  const { group } = await requireFamilyMembership(profileId);
  const token = crypto.randomBytes(16).toString('hex');
  const shortCode = generateShortCode();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  let normalizedEmail: string | null = null;
  if (invitedEmail && invitedEmail.trim()) {
    const candidate = invitedEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate)) {
      throw new ServiceError('Ingresa un correo electrónico válido para autorizar.', 400);
    }
    normalizedEmail = candidate;
  }

  const [inv] = await db
    .insert(familyInvitations)
    .values({
      familyGroupId: group.id,
      token,
      shortCode,
      invitedEmail: normalizedEmail,
      invitedRole,
      createdBy: profileId,
      expiresAt,
    })
    .returning();

  const roleLabel =
    invitedRole === 'mama' ? 'Mamá' : invitedRole === 'papa' ? 'Papá' : 'Cuidador';
  const descText = normalizedEmail
    ? `Se autorizó el acceso directo por correo (${normalizedEmail}) y código ${shortCode} para ${roleLabel}.`
    : `Se generó el código de vinculación ${shortCode} y enlace seguro para ${roleLabel}.`;

  await db.insert(auditLogs).values({
    familyGroupId: group.id,
    userId: profileId,
    action: 'invitation_created',
    entityType: 'family_invitation',
    entityId: inv!.id,
    description: descText,
  });

  return inv!;
}

export async function acceptInvitation(params: {
  profileId: number;
  profileEmail: string;
  fullName: string;
  token: string;
}) {
  const cleanInput = params.token.trim();
  const upperCode = cleanInput.toUpperCase();

  const [inv] = await db
    .select()
    .from(familyInvitations)
    .where(
      or(
        eq(familyInvitations.token, cleanInput),
        eq(familyInvitations.shortCode, upperCode),
      ),
    )
    .limit(1);

  if (!inv) {
    throw new ServiceError('El código o enlace de invitación no es válido.', 404);
  }
  if (inv.acceptedBy && inv.acceptedBy !== params.profileId) {
    throw new ServiceError('Esta invitación ya fue utilizada por otro usuario.', 409);
  }
  if (inv.expiresAt.getTime() < Date.now()) {
    throw new ServiceError('Esta invitación ha expirado. Solicita una nueva.', 410);
  }
  if (
    inv.invitedEmail &&
    inv.invitedEmail.toLowerCase() !== params.profileEmail.trim().toLowerCase()
  ) {
    throw new ServiceError(
      `Esta autorización está reservada para el correo ${inv.invitedEmail}.`,
      403,
    );
  }

  const existingMember = await db
    .select()
    .from(familyMembers)
    .where(eq(familyMembers.userId, params.profileId))
    .limit(1);

  if (existingMember[0] && existingMember[0].familyGroupId !== inv.familyGroupId) {
    throw new ServiceError('Tu cuenta ya pertenece a otro espacio familiar.', 409);
  }

  await db.transaction(async (tx) => {
    await tx
      .update(profiles)
      .set({ fullName: params.fullName.trim() })
      .where(eq(profiles.id, params.profileId));

    if (!existingMember[0]) {
      await tx.insert(familyMembers).values({
        familyGroupId: inv.familyGroupId,
        userId: params.profileId,
        role: inv.invitedRole,
      });
    }

    await tx
      .update(familyInvitations)
      .set({ acceptedBy: params.profileId })
      .where(eq(familyInvitations.id, inv.id));

    await tx.insert(auditLogs).values({
      familyGroupId: inv.familyGroupId,
      userId: params.profileId,
      action: 'invitation_accepted',
      entityType: 'family_member',
      entityId: params.profileId,
      description: `${params.fullName.trim()} se unió al espacio familiar compartido.`,
    });
  });

  broadcastToFamily(inv.familyGroupId, 'family:updated', { action: 'member_joined' });
  return { familyGroupId: inv.familyGroupId };
}

export async function configureMedication(params: {
  profileId: number;
  medicationId: number;
  name: string;
  presentation: string;
  dose: string;
  unit: string;
  frequency: number;
  durationDays: number;
  startDate: string;
  instructions: string;
  scheduledTimes: string[];
  active: boolean;
}) {
  const { group } = await requireFamilyMembership(params.profileId);

  const [med] = await db
    .select()
    .from(medications)
    .innerJoin(children, eq(medications.childId, children.id))
    .where(
      and(
        eq(medications.id, params.medicationId),
        eq(children.familyGroupId, group.id),
      ),
    )
    .limit(1);

  if (!med) {
    throw new ServiceError('Medicamento no encontrado en tu espacio familiar.', 404);
  }

  const validTimes = params.scheduledTimes
    .map((t) => t.trim())
    .filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t));

  if (validTimes.length === 0) {
    throw new ServiceError('Debes indicar al menos una hora exacta válida (HH:MM).', 400);
  }

  const endDate = addDaysToYmd(params.startDate, Math.max(0, params.durationDays - 1));

  await db.transaction(async (tx) => {
    await tx
      .update(medications)
      .set({
        name: params.name.trim(),
        presentation: params.presentation.trim(),
        dose: params.dose.trim(),
        unit: params.unit.trim(),
        frequency: validTimes.length,
        durationDays: params.durationDays,
        startDate: params.startDate,
        endDate,
        instructions: params.instructions.trim(),
        confirmedByParents: true,
        active: params.active,
      })
      .where(eq(medications.id, params.medicationId));

    await tx
      .delete(medicationSchedules)
      .where(eq(medicationSchedules.medicationId, params.medicationId));

    await tx.insert(medicationSchedules).values(
      validTimes.map((time) => ({
        medicationId: params.medicationId,
        scheduledTime: time,
        active: true,
      })),
    );

    const [actor] = await tx.select().from(profiles).where(eq(profiles.id, params.profileId)).limit(1);

    await tx.insert(auditLogs).values({
      familyGroupId: group.id,
      userId: params.profileId,
      action: 'medication_configured',
      entityType: 'medication',
      entityId: params.medicationId,
      description: `${actor?.fullName || 'Cuidador'} confirmó la fórmula de ${params.name.trim()} (${params.dose.trim()} ${params.unit.trim()}) en horarios: ${validTimes.join(', ')}.`,
      metadata: JSON.stringify({ scheduledTimes: validTimes, durationDays: params.durationDays, active: params.active }),
    });
  });

  broadcastToFamily(group.id, 'family:updated', { action: 'medication_configured' });
}

export async function createMedication(params: {
  profileId: number;
  name: string;
  presentation: string;
  dose: string;
  unit: string;
  durationDays: number;
  startDate: string;
  instructions: string;
  scheduledTimes: string[];
}) {
  const { group } = await requireFamilyMembership(params.profileId);
  const [child] = await db
    .select()
    .from(children)
    .where(eq(children.familyGroupId, group.id))
    .limit(1);

  if (!child) throw new ServiceError('Perfil del niño no encontrado.', 404);

  const validTimes = params.scheduledTimes
    .map((t) => t.trim())
    .filter((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t));

  if (validTimes.length === 0) {
    throw new ServiceError('Indica al menos una hora válida para el medicamento.', 400);
  }

  const endDate = addDaysToYmd(params.startDate, Math.max(0, params.durationDays - 1));

  const created = await db.transaction(async (tx) => {
    const [med] = await tx
      .insert(medications)
      .values({
        childId: child.id,
        name: params.name.trim(),
        presentation: params.presentation.trim(),
        dose: params.dose.trim(),
        unit: params.unit.trim(),
        frequency: validTimes.length,
        durationDays: params.durationDays,
        startDate: params.startDate,
        endDate,
        instructions: params.instructions.trim(),
        confirmedByParents: true,
        active: true,
      })
      .returning();

    await tx.insert(medicationSchedules).values(
      validTimes.map((time) => ({
        medicationId: med!.id,
        scheduledTime: time,
        active: true,
      })),
    );

    const [actor] = await tx.select().from(profiles).where(eq(profiles.id, params.profileId)).limit(1);
    await tx.insert(auditLogs).values({
      familyGroupId: group.id,
      userId: params.profileId,
      action: 'medication_created',
      entityType: 'medication',
      entityId: med!.id,
      description: `${actor?.fullName || 'Cuidador'} agregó el medicamento ${params.name.trim()} (${params.dose.trim()} ${params.unit.trim()}).`,
    });

    return med!;
  });

  broadcastToFamily(group.id, 'family:updated', { action: 'medication_created' });
  return created;
}

export async function registerDose(params: {
  profileId: number;
  medicationId: number;
  scheduledAt: string;
  status: 'administered' | 'omitted' | 'delayed';
  notes?: string;
  administeredAtIso?: string;
}) {
  const { group } = await requireFamilyMembership(params.profileId);

  const [medRow] = await db
    .select({
      med: medications,
    })
    .from(medications)
    .innerJoin(children, eq(medications.childId, children.id))
    .where(and(eq(medications.id, params.medicationId), eq(children.familyGroupId, group.id)))
    .limit(1);

  if (!medRow) {
    throw new ServiceError('Medicamento no encontrado.', 404);
  }

  const administeredAt =
    params.status === 'omitted'
      ? null
      : params.administeredAtIso
        ? new Date(params.administeredAtIso)
        : new Date();

  const [actor] = await db.select().from(profiles).where(eq(profiles.id, params.profileId)).limit(1);

  const inserted = await db.transaction(async (tx) => {
    const attempt = await tx
      .insert(doseLogs)
      .values({
        medicationId: params.medicationId,
        scheduledAt: params.scheduledAt,
        administeredAt,
        administeredBy: params.profileId,
        status: params.status,
        notes: (params.notes || '').trim(),
      })
      .onConflictDoNothing({
        target: [doseLogs.medicationId, doseLogs.scheduledAt],
      })
      .returning();

    if (!attempt[0]) {
      const [existing] = await tx
        .select({
          log: doseLogs,
          userName: profiles.fullName,
        })
        .from(doseLogs)
        .innerJoin(profiles, eq(doseLogs.administeredBy, profiles.id))
        .where(
          and(
            eq(doseLogs.medicationId, params.medicationId),
            eq(doseLogs.scheduledAt, params.scheduledAt),
          ),
        )
        .limit(1);

      throw new ServiceError(
        `Esta dosis ya fue registrada por ${existing?.userName || 'el otro cuidador'}.`,
        409,
        { existingLog: existing },
      );
    }

    const statusLabel =
      params.status === 'administered'
        ? 'administró'
        : params.status === 'delayed'
          ? 'registró con retraso'
          : 'marcó como omitida';

    await tx.insert(auditLogs).values({
      familyGroupId: group.id,
      userId: params.profileId,
      action: `dose_${params.status}`,
      entityType: 'dose_log',
      entityId: attempt[0].id,
      description: `${actor?.fullName || 'Cuidador'} ${statusLabel} ${medRow.med.name} (${medRow.med.dose} ${medRow.med.unit}) del horario ${params.scheduledAt.slice(11, 16)}.`,
      metadata: JSON.stringify({
        medicationId: params.medicationId,
        scheduledAt: params.scheduledAt,
        status: params.status,
        notes: params.notes || '',
      }),
    });

    return attempt[0];
  });

  await cancelPendingMedicationNotifications(params.medicationId, params.scheduledAt);
  broadcastToFamily(group.id, 'family:updated', {
    action: 'dose_registered',
    medicationId: params.medicationId,
    scheduledAt: params.scheduledAt,
    by: actor?.fullName,
  });

  // Notify other caregivers immediately via Web Push and in-app banner
  void (async () => {
    try {
      const [childRow] = await db
        .select({ name: children.name })
        .from(children)
        .where(eq(children.id, medRow.med.childId))
        .limit(1);
      const childShort = childRow?.name?.split(' ')[0] || 'Cristopher';
      const actorName = actor?.fullName || 'El otro cuidador';
      const statusText =
        params.status === 'administered'
          ? 'ya administró'
          : params.status === 'delayed'
            ? 'registró con retraso'
            : 'marcó como omitida';
      const title = `💊 ${actorName} ${statusText} ${medRow.med.name}`;
      const body = `Para ${childShort}: ${medRow.med.dose} ${medRow.med.unit} (horario ${params.scheduledAt.slice(11, 16)}).`;

      const otherMembers = await db
        .select({
          profile: profiles,
          role: familyMembers.role,
        })
        .from(familyMembers)
        .innerJoin(profiles, eq(familyMembers.userId, profiles.id))
        .where(eq(familyMembers.familyGroupId, group.id));

      for (const m of otherMembers) {
        if (m.profile.id === params.profileId) continue;
        if (!m.profile.notificationsEnabled || !m.profile.medNotificationsEnabled) continue;

        await sendWebPushToUser(m.profile.id, {
          title,
          body,
          tag: `dose-instant-${params.medicationId}-${params.scheduledAt}`,
          url: '/',
        });

        broadcastToFamily(group.id, 'reminder:alert', {
          kind: 'dose_registered',
          targetRole: m.role,
          title,
          body,
        });
      }
    } catch (notifyErr) {
      console.error('Instant dose push notification error:', notifyErr);
    }
  })();

  return inserted;
}

export async function annotateDoseCorrection(params: {
  profileId: number;
  doseLogId: number;
  correctionNote: string;
}) {
  const { group } = await requireFamilyMembership(params.profileId);

  const [row] = await db
    .select({ log: doseLogs, med: medications })
    .from(doseLogs)
    .innerJoin(medications, eq(doseLogs.medicationId, medications.id))
    .innerJoin(children, eq(medications.childId, children.id))
    .where(and(eq(doseLogs.id, params.doseLogId), eq(children.familyGroupId, group.id)))
    .limit(1);

  if (!row) {
    throw new ServiceError('Registro de dosis no encontrado.', 404);
  }

  const [actor] = await db.select().from(profiles).where(eq(profiles.id, params.profileId)).limit(1);
  const stamp = getZonedParts(new Date(), group.timezone);
  const formattedNote = `[${stamp.dateStr} ${stamp.timeStr} · ${actor?.fullName || 'Cuidador'}]: ${params.correctionNote.trim()}`;
  const combined = row.log.correctionNote
    ? `${row.log.correctionNote}\n${formattedNote}`
    : formattedNote;

  await db.transaction(async (tx) => {
    await tx
      .update(doseLogs)
      .set({ correctionNote: combined })
      .where(eq(doseLogs.id, params.doseLogId));

    await tx.insert(auditLogs).values({
      familyGroupId: group.id,
      userId: params.profileId,
      action: 'dose_annotation',
      entityType: 'dose_log',
      entityId: params.doseLogId,
      description: `${actor?.fullName || 'Cuidador'} agregó una anotación aclaratoria en ${row.med.name}: "${params.correctionNote.trim()}".`,
    });
  });

  broadcastToFamily(group.id, 'family:updated', { action: 'dose_annotated' });
}

function validateAndCleanImage(dataUrlOrBase64: string, mimeType: string) {
  const allowed = new Set(['image/jpeg', 'image/png', 'image/webp']);
  if (!allowed.has(mimeType)) {
    throw new ServiceError('Formato de imagen no compatible. Usa JPEG, PNG o WebP.', 400);
  }
  const cleaned = dataUrlOrBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
  if (!cleaned || cleaned.length > 8_000_000) {
    throw new ServiceError('La imagen excede el tamaño máximo permitido (aprox. 5 MB).', 400);
  }
  return cleaned;
}

export async function registerCareLog(params: {
  profileId: number;
  careActivityId: number;
  completedAtIso?: string;
  observations?: string;
  photoDataBase64?: string;
  photoMimeType?: string;
  photoNotes?: string;
}) {
  const { group } = await requireFamilyMembership(params.profileId);

  const [row] = await db
    .select({ activity: careActivities, child: children })
    .from(careActivities)
    .innerJoin(children, eq(careActivities.childId, children.id))
    .where(and(eq(careActivities.id, params.careActivityId), eq(children.familyGroupId, group.id)))
    .limit(1);

  if (!row) {
    throw new ServiceError('Actividad de curación no encontrada.', 404);
  }

  const completedAt = params.completedAtIso ? new Date(params.completedAtIso) : new Date();
  const zonedCompleted = getZonedParts(completedAt, group.timezone);
  const nextDueDate = addDaysToYmd(zonedCompleted.dateStr, row.activity.frequencyDays);
  const [actor] = await db.select().from(profiles).where(eq(profiles.id, params.profileId)).limit(1);

  let cleanedPhoto: string | null = null;
  if (params.photoDataBase64 && params.photoMimeType) {
    cleanedPhoto = validateAndCleanImage(params.photoDataBase64, params.photoMimeType);
  }

  const created = await db.transaction(async (tx) => {
    const [careLog] = await tx
      .insert(careLogs)
      .values({
        careActivityId: row.activity.id,
        completedAt,
        completedBy: params.profileId,
        observations: (params.observations || '').trim(),
      })
      .returning();

    await tx
      .update(careActivities)
      .set({
        lastCompletedAt: completedAt,
        nextDueDate,
      })
      .where(eq(careActivities.id, row.activity.id));

    await tx.insert(auditLogs).values({
      familyGroupId: group.id,
      userId: params.profileId,
      action: 'care_completed',
      entityType: 'care_log',
      entityId: careLog!.id,
      description: `${actor?.fullName || 'Cuidador'} registró ${row.activity.activityType}. Próxima curación: ${nextDueDate}.`,
      metadata: JSON.stringify({ observations: params.observations || '', nextDueDate }),
    });

    if (cleanedPhoto && params.photoMimeType) {
      const storagePath = `private/child_${row.child.id}/care_${careLog!.id}_${Date.now()}.bin`;
      const [photo] = await tx
        .insert(woundPhotos)
        .values({
          childId: row.child.id,
          careLogId: careLog!.id,
          storagePath,
          mimeType: params.photoMimeType,
          capturedAt: completedAt,
          uploadedBy: params.profileId,
          notes: (params.photoNotes || params.observations || '').trim(),
        })
        .returning();

      await tx.insert(woundPhotoBlobs).values({
        photoId: photo!.id,
        dataBase64: cleanedPhoto,
      });

      await tx.insert(auditLogs).values({
        familyGroupId: group.id,
        userId: params.profileId,
        action: 'photo_uploaded',
        entityType: 'wound_photo',
        entityId: photo!.id,
        description: `${actor?.fullName || 'Cuidador'} adjuntó una fotografía clínica asociada a la curación.`,
      });
    }

    return careLog!;
  });

  broadcastToFamily(group.id, 'family:updated', { action: 'care_completed' });
  return created;
}

export async function uploadWoundPhoto(params: {
  profileId: number;
  careLogId?: number | null;
  dataBase64: string;
  mimeType: string;
  notes?: string;
  capturedAtIso?: string;
}) {
  const { group } = await requireFamilyMembership(params.profileId);
  const [child] = await db
    .select()
    .from(children)
    .where(eq(children.familyGroupId, group.id))
    .limit(1);

  if (!child) throw new ServiceError('Perfil del niño no encontrado.', 404);

  const cleaned = validateAndCleanImage(params.dataBase64, params.mimeType);
  const capturedAt = params.capturedAtIso ? new Date(params.capturedAtIso) : new Date();
  const [actor] = await db.select().from(profiles).where(eq(profiles.id, params.profileId)).limit(1);

  const photo = await db.transaction(async (tx) => {
    const storagePath = `private/child_${child.id}/photo_${Date.now()}.bin`;
    const [inserted] = await tx
      .insert(woundPhotos)
      .values({
        childId: child.id,
        careLogId: params.careLogId || null,
        storagePath,
        mimeType: params.mimeType,
        capturedAt,
        uploadedBy: params.profileId,
        notes: (params.notes || '').trim(),
      })
      .returning();

    await tx.insert(woundPhotoBlobs).values({
      photoId: inserted!.id,
      dataBase64: cleaned,
    });

    await tx.insert(auditLogs).values({
      familyGroupId: group.id,
      userId: params.profileId,
      action: 'photo_uploaded',
      entityType: 'wound_photo',
      entityId: inserted!.id,
      description: `${actor?.fullName || 'Cuidador'} registró una nueva fotografía en Evolución de Cris.`,
    });

    return inserted!;
  });

  broadcastToFamily(group.id, 'family:updated', { action: 'photo_uploaded' });
  return { ...photo, signedUrl: signPhotoUrl(photo.id, 900) };
}

export async function getSignedPhotoBlob(photoId: number) {
  const [row] = await db
    .select({
      photo: woundPhotos,
      blob: woundPhotoBlobs,
    })
    .from(woundPhotos)
    .innerJoin(woundPhotoBlobs, eq(woundPhotos.id, woundPhotoBlobs.photoId))
    .where(eq(woundPhotos.id, photoId))
    .limit(1);

  return row || null;
}

export async function deleteWoundPhoto(params: { profileId: number; photoId: number }) {
  const { group, membership } = await requireFamilyMembership(params.profileId);

  const [row] = await db
    .select({ photo: woundPhotos, child: children })
    .from(woundPhotos)
    .innerJoin(children, eq(woundPhotos.childId, children.id))
    .where(and(eq(woundPhotos.id, params.photoId), eq(children.familyGroupId, group.id)))
    .limit(1);

  if (!row) {
    throw new ServiceError('Fotografía no encontrada o sin acceso autorizado.', 404);
  }

  if (row.photo.isLocked && membership.role === 'mama') {
    throw new ServiceError(
      'Esta imagen es una constancia especial protegida y Mamá no puede modificarla ni borrarla.',
      403,
    );
  }

  const [actor] = await db.select().from(profiles).where(eq(profiles.id, params.profileId)).limit(1);
  const zonedCaptured = getZonedParts(row.photo.capturedAt, group.timezone);

  await db.transaction(async (tx) => {
    await tx.delete(woundPhotos).where(eq(woundPhotos.id, params.photoId));

    await tx.insert(auditLogs).values({
      familyGroupId: group.id,
      userId: params.profileId,
      action: 'photo_deleted',
      entityType: 'wound_photo',
      entityId: params.photoId,
      description: `${actor?.fullName || 'Cuidador'} eliminó una fotografía de Evolución de Cris (${zonedCaptured.dateStr} ${zonedCaptured.timeStr}).`,
      metadata: JSON.stringify({
        capturedAt: row.photo.capturedAt.toISOString(),
        uploadedBy: row.photo.uploadedBy,
      }),
    });
  });

  broadcastToFamily(group.id, 'family:updated', {
    action: 'photo_deleted',
    photoId: params.photoId,
  });
}

export async function acceptSecretDate(params: {
  profileId: number;
  dataBase64: string;
  mimeType: string;
}) {
  const { group } = await requireFamilyMembership(params.profileId);
  const [child] = await db
    .select()
    .from(children)
    .where(eq(children.familyGroupId, group.id))
    .limit(1);

  if (!child) throw new ServiceError('Perfil del niño no encontrado.', 404);

  const cleaned = validateAndCleanImage(params.dataBase64, params.mimeType);
  const now = new Date();
  const zonedNow = getZonedParts(now, group.timezone);
  const [actor] = await db.select().from(profiles).where(eq(profiles.id, params.profileId)).limit(1);
  const actorName = actor?.fullName || 'Mamá';

  const photo = await db.transaction(async (tx) => {
    const storagePath = `private/child_${child.id}/secret_date_${Date.now()}.bin`;
    const [inserted] = await tx
      .insert(woundPhotos)
      .values({
        childId: child.id,
        careLogId: null,
        photoKind: 'secret_date',
        isLocked: true,
        storagePath,
        mimeType: params.mimeType,
        capturedAt: now,
        uploadedBy: params.profileId,
        notes: `💌 Constancia oficial: ${actorName} aceptó tener una cita con Papá (${zonedNow.dateStr} ${zonedNow.timeStr}). Imagen protegida.`,
      })
      .returning();

    await tx.insert(woundPhotoBlobs).values({
      photoId: inserted!.id,
      dataBase64: cleaned,
    });

    await tx.insert(auditLogs).values({
      familyGroupId: group.id,
      userId: params.profileId,
      action: 'secret_date_accepted',
      entityType: 'wound_photo',
      entityId: inserted!.id,
      description: `💌 ¡${actorName} aceptó oficialmente tener una cita con Papá! Quedó constancia en imagen protegida.`,
      metadata: JSON.stringify({
        acceptedAt: now.toISOString(),
        photoId: inserted!.id,
      }),
    });

    return inserted!;
  });

  // Notify every Papá in the family group via Web Push + notification_logs
  const papaMembers = await db
    .select({
      profile: profiles,
      role: familyMembers.role,
    })
    .from(familyMembers)
    .innerJoin(profiles, eq(familyMembers.userId, profiles.id))
    .where(and(eq(familyMembers.familyGroupId, group.id), eq(familyMembers.role, 'papa')));

  const alertTitle = '💌 ¡Aceptó la cita contigo!';
  const alertBody = `${actorName} acaba de aceptar oficialmente una cita con Papá. La constancia quedó guardada como imagen imborrable para Mamá.`;
  const slotKey = `${zonedNow.dateStr}T${zonedNow.timeStr}`;

  for (const papa of papaMembers) {
    const pushed = await sendWebPushToUser(papa.profile.id, {
      title: alertTitle,
      body: alertBody,
      tag: `secret-date-${photo.id}`,
      url: '/?tab=fotos',
    });

    await db.insert(notificationLogs).values({
      userId: papa.profile.id,
      reminderType: 'secret_date',
      scheduledAt: slotKey,
      sentAt: now,
      status: pushed ? 'sent' : 'pending',
    });
  }

  broadcastToFamily(group.id, 'family:updated', {
    action: 'secret_date_accepted',
    photoId: photo.id,
  });

  broadcastToFamily(group.id, 'reminder:alert', {
    kind: 'secret_date_accepted',
    targetRole: 'papa',
    title: alertTitle,
    body: alertBody,
  });

  return {
    photo: { ...photo, signedUrl: signPhotoUrl(photo.id, 900) },
    notifiedPapaCount: papaMembers.length,
  };
}

export async function updateSettings(params: {
  profileId: number;
  fullName?: string;
  notificationsEnabled?: boolean;
  medNotificationsEnabled?: boolean;
  careNotificationsEnabled?: boolean;
  careReminderHour?: number;
  overdueReminderMinutes?: number;
  childName?: string;
  treatmentStartDate?: string;
  timezone?: string;
  careFrequencyDays?: number;
  careStartDate?: string;
}) {
  const { group } = await requireFamilyMembership(params.profileId);

  await db.transaction(async (tx) => {
    const profilePatch: Record<string, unknown> = {};
    if (params.fullName?.trim()) profilePatch['fullName'] = params.fullName.trim();
    if (typeof params.notificationsEnabled === 'boolean') {
      profilePatch['notificationsEnabled'] = params.notificationsEnabled;
    }
    if (typeof params.medNotificationsEnabled === 'boolean') {
      profilePatch['medNotificationsEnabled'] = params.medNotificationsEnabled;
    }
    if (typeof params.careNotificationsEnabled === 'boolean') {
      profilePatch['careNotificationsEnabled'] = params.careNotificationsEnabled;
    }
    if (typeof params.careReminderHour === 'number') {
      profilePatch['careReminderHour'] = Math.max(6, Math.min(21, Math.round(params.careReminderHour)));
    }
    if (typeof params.overdueReminderMinutes === 'number') {
      profilePatch['overdueReminderMinutes'] = Math.max(5, Math.min(120, params.overdueReminderMinutes));
    }

    if (Object.keys(profilePatch).length > 0) {
      await tx.update(profiles).set(profilePatch).where(eq(profiles.id, params.profileId));
    }

    const groupPatch: Record<string, unknown> = {};
    if (params.treatmentStartDate) groupPatch['treatmentStartDate'] = params.treatmentStartDate;
    if (params.timezone && isValidTimeZone(params.timezone)) {
      groupPatch['timezone'] = params.timezone;
    }
    if (Object.keys(groupPatch).length > 0) {
      await tx.update(familyGroups).set(groupPatch).where(eq(familyGroups.id, group.id));
    }

    const [child] = await tx
      .select()
      .from(children)
      .where(eq(children.familyGroupId, group.id))
      .limit(1);

    if (child && params.childName?.trim()) {
      await tx
        .update(children)
        .set({ name: params.childName.trim() })
        .where(eq(children.id, child.id));
      await tx
        .update(familyGroups)
        .set({ name: `Cuidado de ${params.childName.trim()}` })
        .where(eq(familyGroups.id, group.id));
    }

    if (child && (params.careFrequencyDays || params.careStartDate)) {
      const [act] = await tx
        .select()
        .from(careActivities)
        .where(eq(careActivities.childId, child.id))
        .limit(1);
      if (act) {
        const freq = params.careFrequencyDays ? Math.max(1, params.careFrequencyDays) : act.frequencyDays;
        const start = params.careStartDate || act.startDate;
        const baseYmd = act.lastCompletedAt
          ? getZonedParts(act.lastCompletedAt, params.timezone || group.timezone).dateStr
          : start;
        await tx
          .update(careActivities)
          .set({
            frequencyDays: freq,
            startDate: start,
            nextDueDate: addDaysToYmd(baseYmd, freq),
          })
          .where(eq(careActivities.id, act.id));
      }
    }

    const [actor] = await tx.select().from(profiles).where(eq(profiles.id, params.profileId)).limit(1);
    await tx.insert(auditLogs).values({
      familyGroupId: group.id,
      userId: params.profileId,
      action: 'settings_updated',
      entityType: 'family_group',
      entityId: group.id,
      description: `${actor?.fullName || 'Cuidador'} actualizó la configuración del tratamiento y preferencias.`,
    });
  });

  broadcastToFamily(group.id, 'family:updated', { action: 'settings_updated' });
}

export async function savePushSubscription(
  profileId: number,
  subscription: { endpoint: string; keys?: Record<string, string> },
) {
  if (!subscription?.endpoint) {
    throw new ServiceError('Suscripción push inválida.', 400);
  }
  await db
    .insert(notificationSubscriptions)
    .values({
      userId: profileId,
      endpoint: subscription.endpoint,
      subscriptionData: JSON.stringify(subscription),
      active: true,
    })
    .onConflictDoUpdate({
      target: notificationSubscriptions.endpoint,
      set: {
        userId: profileId,
        subscriptionData: JSON.stringify(subscription),
        active: true,
      },
    });
}

export async function removePushSubscription(profileId: number, endpoint?: string) {
  if (endpoint) {
    await db
      .update(notificationSubscriptions)
      .set({ active: false })
      .where(
        and(
          eq(notificationSubscriptions.userId, profileId),
          eq(notificationSubscriptions.endpoint, endpoint),
        ),
      );
  } else {
    await db
      .update(notificationSubscriptions)
      .set({ active: false })
      .where(eq(notificationSubscriptions.userId, profileId));
  }
}
