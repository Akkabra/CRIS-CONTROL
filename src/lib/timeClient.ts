import type { ComputedDoseSlot, DoseLog, Medication, PendingSyncAction } from '../types/app';

export function getZonedNow(timeZone = 'America/Bogota') {
  const now = new Date();
  let safeTz = timeZone;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: safeTz });
  } catch {
    safeTz = 'America/Bogota';
  }
  const dtf = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = dtf.formatToParts(now);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hour = map['hour'] === '24' ? '00' : map['hour']!;
  const dateStr = `${map['year']}-${map['month']}-${map['day']}`;
  const timeStr = `${hour}:${map['minute']}`;
  return {
    dateStr,
    timeStr,
    isoLocal: `${dateStr}T${timeStr}`,
  };
}

export function formatFriendlyDate(dateInput: Date | string, timeZone = 'America/Bogota'): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return new Intl.DateTimeFormat('es-CO', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(d);
}

export function formatShortDateTime(dateInput: Date | string, timeZone = 'America/Bogota'): string {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  if (Number.isNaN(d.getTime())) return String(dateInput);
  return new Intl.DateTimeFormat('es-CO', {
    timeZone,
    day: '2-digit',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export function formatYmdSpanish(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'UTC',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(dt);
}

export function formatTime12h(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function diffDaysYmd(fromYmd: string, toYmd: string): number {
  const [y1, m1, d1] = fromYmd.split('-').map(Number);
  const [y2, m2, d2] = toYmd.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return 0;
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
}

export function minutesBetweenIsoLocal(fromIsoLocal: string, toIsoLocal: string): number {
  const [d1, t1] = fromIsoLocal.split('T');
  const [d2, t2] = toIsoLocal.split('T');
  const [y1, m1, day1] = (d1 || '').split('-').map(Number);
  const [h1, min1] = (t1 || '').split(':').map(Number);
  const [y2, m2, day2] = (d2 || '').split('-').map(Number);
  const [h2, min2] = (t2 || '').split(':').map(Number);
  const ms1 = Date.UTC(y1!, m1! - 1, day1!, h1!, min1!);
  const ms2 = Date.UTC(y2!, m2! - 1, day2!, h2!, min2!);
  return Math.round((ms2 - ms1) / 60000);
}

export function formatRemainingLabel(minutesDelta: number): string {
  if (minutesDelta === 0) return 'Ahora mismo';
  if (minutesDelta < 0) {
    const abs = Math.abs(minutesDelta);
    if (abs < 60) return `Atrasada ${abs} min`;
    const hrs = Math.floor(abs / 60);
    const mins = abs % 60;
    return mins > 0 ? `Atrasada ${hrs} h ${mins} min` : `Atrasada ${hrs} h`;
  }
  if (minutesDelta < 60) return `En ${minutesDelta} min`;
  const hrs = Math.floor(minutesDelta / 60);
  const mins = minutesDelta % 60;
  return mins > 0 ? `En ${hrs} h ${mins} min` : `En ${hrs} h`;
}

export function computeTodayDoseSlots(
  medications: Medication[],
  doseLogs: DoseLog[],
  pendingQueue: PendingSyncAction[],
  timeZone: string,
): ComputedDoseSlot[] {
  const now = getZonedNow(timeZone);
  const slots: ComputedDoseSlot[] = [];

  for (const med of medications) {
    if (!med.active || !med.confirmedByParents) continue;
    if (now.dateStr < med.startDate || now.dateStr > med.endDate) continue;

    for (const sched of med.schedules) {
      if (!sched.active) continue;
      const scheduledAt = `${now.dateStr}T${sched.scheduledTime}`;
      const existingLog =
        doseLogs.find((l) => l.medicationId === med.id && l.scheduledAt === scheduledAt) || null;
      const pendingOffline =
        pendingQueue.find(
          (q) =>
            q.type === 'register_dose' &&
            Number(q.payload['medicationId']) === med.id &&
            String(q.payload['scheduledAt']) === scheduledAt,
        ) || null;

      // positive = future, negative = past due
      const minutesDelta = minutesBetweenIsoLocal(now.isoLocal, scheduledAt);

      let state: ComputedDoseSlot['state'] = 'pending';
      if (existingLog) {
        state = existingLog.status;
      } else if (pendingOffline) {
        state = 'pending_sync';
      } else if (minutesDelta < -10) {
        state = 'overdue';
      } else if (minutesDelta <= 45) {
        state = 'due_soon';
      }

      slots.push({
        medication: med,
        scheduledTime: sched.scheduledTime,
        scheduledAt,
        doseLog: existingLog,
        pendingOffline,
        minutesDelta,
        state,
      });
    }
  }

  return slots.sort((a, b) => a.scheduledTime.localeCompare(b.scheduledTime));
}
