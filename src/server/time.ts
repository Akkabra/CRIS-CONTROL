export function getZonedParts(date: Date, timeZone = 'America/Bogota') {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'America/Bogota';
  const dtf = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = dtf.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hour = map['hour'] === '24' ? '00' : map['hour']!;
  const dateStr = `${map['year']}-${map['month']}-${map['day']}`;
  const timeStr = `${hour}:${map['minute']}`;
  return {
    year: Number(map['year']),
    month: Number(map['month']),
    day: Number(map['day']),
    hour: Number(hour),
    minute: Number(map['minute']),
    second: Number(map['second']),
    dateStr,
    timeStr,
    isoLocal: `${dateStr}T${timeStr}`,
  };
}

export function isValidTimeZone(tz: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function addDaysToYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, (m! - 1), d! + days));
  return dt.toISOString().slice(0, 10);
}

export function diffDaysYmd(fromYmd: string, toYmd: string): number {
  const [y1, m1, d1] = fromYmd.split('-').map(Number);
  const [y2, m2, d2] = toYmd.split('-').map(Number);
  const t1 = Date.UTC(y1!, m1! - 1, d1!);
  const t2 = Date.UTC(y2!, m2! - 1, d2!);
  return Math.round((t2 - t1) / 86400000);
}

export function minutesBetweenLocalSlots(fromIsoLocal: string, toIsoLocal: string): number {
  const [d1, t1] = fromIsoLocal.split('T');
  const [d2, t2] = toIsoLocal.split('T');
  const [y1, m1, day1] = d1!.split('-').map(Number);
  const [h1, min1] = t1!.split(':').map(Number);
  const [y2, m2, day2] = d2!.split('-').map(Number);
  const [h2, min2] = t2!.split(':').map(Number);

  const ms1 = Date.UTC(y1!, m1! - 1, day1!, h1!, min1!);
  const ms2 = Date.UTC(y2!, m2! - 1, day2!, h2!, min2!);
  return Math.round((ms2 - ms1) / 60000);
}
