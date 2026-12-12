import { sql } from 'drizzle-orm';
import { db, hasDatabaseConfig } from './index.ts';

let schemaInitPromise: Promise<void> | null = null;

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS profiles (
    id SERIAL PRIMARY KEY,
    uid TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    notifications_enabled BOOLEAN NOT NULL DEFAULT true,
    med_notifications_enabled BOOLEAN NOT NULL DEFAULT true,
    care_notifications_enabled BOOLEAN NOT NULL DEFAULT true,
    care_reminder_hour INTEGER NOT NULL DEFAULT 8,
    overdue_reminder_minutes INTEGER NOT NULL DEFAULT 15,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS family_groups (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    timezone TEXT NOT NULL DEFAULT 'America/Bogota',
    treatment_start_date TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS family_members (
    id SERIAL PRIMARY KEY,
    family_group_id INTEGER NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS family_members_group_user_idx
    ON family_members (family_group_id, user_id)`,
  `CREATE TABLE IF NOT EXISTS family_invitations (
    id SERIAL PRIMARY KEY,
    family_group_id INTEGER NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    short_code TEXT,
    invited_email TEXT,
    invited_role TEXT NOT NULL,
    created_by INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    accepted_by INTEGER REFERENCES profiles(id) ON DELETE SET NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS children (
    id SERIAL PRIMARY KEY,
    family_group_id INTEGER NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    birth_date TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS medications (
    id SERIAL PRIMARY KEY,
    child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    presentation TEXT NOT NULL,
    dose TEXT NOT NULL,
    unit TEXT NOT NULL,
    frequency INTEGER NOT NULL,
    duration_days INTEGER NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    instructions TEXT NOT NULL DEFAULT '',
    confirmed_by_parents BOOLEAN NOT NULL DEFAULT false,
    active BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS medication_schedules (
    id SERIAL PRIMARY KEY,
    medication_id INTEGER NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
    scheduled_time TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT true
  )`,
  `CREATE TABLE IF NOT EXISTS dose_logs (
    id SERIAL PRIMARY KEY,
    medication_id INTEGER NOT NULL REFERENCES medications(id) ON DELETE CASCADE,
    scheduled_at TEXT NOT NULL,
    administered_at TIMESTAMPTZ,
    administered_by INTEGER NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
    status TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    correction_note TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE UNIQUE INDEX IF NOT EXISTS dose_logs_med_scheduled_idx
    ON dose_logs (medication_id, scheduled_at)`,
  `CREATE TABLE IF NOT EXISTS care_activities (
    id SERIAL PRIMARY KEY,
    child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    activity_type TEXT NOT NULL,
    frequency_days INTEGER NOT NULL DEFAULT 4,
    start_date TEXT NOT NULL,
    next_due_date TEXT NOT NULL,
    last_completed_at TIMESTAMPTZ,
    active BOOLEAN NOT NULL DEFAULT true
  )`,
  `CREATE TABLE IF NOT EXISTS care_logs (
    id SERIAL PRIMARY KEY,
    care_activity_id INTEGER NOT NULL REFERENCES care_activities(id) ON DELETE CASCADE,
    completed_at TIMESTAMPTZ NOT NULL,
    completed_by INTEGER NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
    observations TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS wound_photos (
    id SERIAL PRIMARY KEY,
    child_id INTEGER NOT NULL REFERENCES children(id) ON DELETE CASCADE,
    care_log_id INTEGER REFERENCES care_logs(id) ON DELETE SET NULL,
    photo_kind TEXT NOT NULL DEFAULT 'wound',
    is_locked BOOLEAN NOT NULL DEFAULT false,
    storage_path TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    captured_at TIMESTAMPTZ NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    uploaded_by INTEGER NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
    notes TEXT NOT NULL DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS wound_photo_blobs (
    id SERIAL PRIMARY KEY,
    photo_id INTEGER NOT NULL UNIQUE REFERENCES wound_photos(id) ON DELETE CASCADE,
    data_base64 TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS notification_subscriptions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    endpoint TEXT NOT NULL UNIQUE,
    subscription_data TEXT NOT NULL,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS notification_logs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    medication_id INTEGER REFERENCES medications(id) ON DELETE CASCADE,
    care_activity_id INTEGER REFERENCES care_activities(id) ON DELETE CASCADE,
    dose_log_id INTEGER REFERENCES dose_logs(id) ON DELETE SET NULL,
    reminder_type TEXT NOT NULL,
    scheduled_at TEXT NOT NULL,
    sent_at TIMESTAMPTZ,
    status TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    family_group_id INTEGER NOT NULL REFERENCES family_groups(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id INTEGER,
    description TEXT NOT NULL,
    metadata TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
  `CREATE TABLE IF NOT EXISTS system_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`,
];

export function ensureDatabaseSchema(): Promise<void> {
  if (!hasDatabaseConfig()) {
    return Promise.reject(
      new Error('Falta configurar DATABASE_URL para conectar con la base de datos PostgreSQL.'),
    );
  }

  if (schemaInitPromise) {
    return schemaInitPromise;
  }

  schemaInitPromise = (async () => {
    const check = await db.execute(
      sql`SELECT to_regclass('public.profiles') AS profiles_tbl, to_regclass('public.system_config') AS config_tbl`,
    );
    const row = (check.rows?.[0] ?? {}) as {
      profiles_tbl?: string | null;
      config_tbl?: string | null;
    };
    if (row.profiles_tbl && row.config_tbl) {
      return;
    }

    for (const statement of SCHEMA_STATEMENTS) {
      await db.execute(sql.raw(statement));
    }
  })().catch((err) => {
    schemaInitPromise = null;
    throw err;
  });

  return schemaInitPromise;
}
