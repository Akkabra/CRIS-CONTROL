import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const profiles = pgTable('profiles', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  notificationsEnabled: boolean('notifications_enabled').notNull().default(true),
  medNotificationsEnabled: boolean('med_notifications_enabled').notNull().default(true),
  careNotificationsEnabled: boolean('care_notifications_enabled').notNull().default(true),
  careReminderHour: integer('care_reminder_hour').notNull().default(8),
  overdueReminderMinutes: integer('overdue_reminder_minutes').notNull().default(15),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const familyGroups = pgTable('family_groups', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  timezone: text('timezone').notNull().default('America/Bogota'),
  treatmentStartDate: text('treatment_start_date').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const familyMembers = pgTable(
  'family_members',
  {
    id: serial('id').primaryKey(),
    familyGroupId: integer('family_group_id')
      .references(() => familyGroups.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => profiles.id, { onDelete: 'cascade' })
      .notNull(),
    role: text('role').notNull(), // 'papa' | 'mama' | 'cuidador'
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('family_members_group_user_idx').on(table.familyGroupId, table.userId),
  ],
);

export const familyInvitations = pgTable('family_invitations', {
  id: serial('id').primaryKey(),
  familyGroupId: integer('family_group_id')
    .references(() => familyGroups.id, { onDelete: 'cascade' })
    .notNull(),
  token: text('token').notNull().unique(),
  shortCode: text('short_code'),
  invitedEmail: text('invited_email'),
  invitedRole: text('invited_role').notNull(),
  createdBy: integer('created_by')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  acceptedBy: integer('accepted_by').references(() => profiles.id, {
    onDelete: 'set null',
  }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const children = pgTable('children', {
  id: serial('id').primaryKey(),
  familyGroupId: integer('family_group_id')
    .references(() => familyGroups.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  birthDate: text('birth_date'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const medications = pgTable('medications', {
  id: serial('id').primaryKey(),
  childId: integer('child_id')
    .references(() => children.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  presentation: text('presentation').notNull(),
  dose: text('dose').notNull(),
  unit: text('unit').notNull(),
  frequency: integer('frequency').notNull(),
  durationDays: integer('duration_days').notNull(),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').notNull(),
  instructions: text('instructions').notNull().default(''),
  confirmedByParents: boolean('confirmed_by_parents').notNull().default(false),
  active: boolean('active').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const medicationSchedules = pgTable('medication_schedules', {
  id: serial('id').primaryKey(),
  medicationId: integer('medication_id')
    .references(() => medications.id, { onDelete: 'cascade' })
    .notNull(),
  scheduledTime: text('scheduled_time').notNull(), // HH:mm
  active: boolean('active').notNull().default(true),
});

export const doseLogs = pgTable(
  'dose_logs',
  {
    id: serial('id').primaryKey(),
    medicationId: integer('medication_id')
      .references(() => medications.id, { onDelete: 'cascade' })
      .notNull(),
    scheduledAt: text('scheduled_at').notNull(), // YYYY-MM-DDTHH:mm
    administeredAt: timestamp('administered_at', { withTimezone: true }),
    administeredBy: integer('administered_by')
      .references(() => profiles.id, { onDelete: 'restrict' })
      .notNull(),
    status: text('status').notNull(), // 'administered' | 'omitted' | 'delayed'
    notes: text('notes').notNull().default(''),
    correctionNote: text('correction_note'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('dose_logs_med_scheduled_idx').on(table.medicationId, table.scheduledAt),
  ],
);

export const careActivities = pgTable('care_activities', {
  id: serial('id').primaryKey(),
  childId: integer('child_id')
    .references(() => children.id, { onDelete: 'cascade' })
    .notNull(),
  activityType: text('activity_type').notNull(),
  frequencyDays: integer('frequency_days').notNull().default(4),
  startDate: text('start_date').notNull(),
  nextDueDate: text('next_due_date').notNull(),
  lastCompletedAt: timestamp('last_completed_at', { withTimezone: true }),
  active: boolean('active').notNull().default(true),
});

export const careLogs = pgTable('care_logs', {
  id: serial('id').primaryKey(),
  careActivityId: integer('care_activity_id')
    .references(() => careActivities.id, { onDelete: 'cascade' })
    .notNull(),
  completedAt: timestamp('completed_at', { withTimezone: true }).notNull(),
  completedBy: integer('completed_by')
    .references(() => profiles.id, { onDelete: 'restrict' })
    .notNull(),
  observations: text('observations').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const woundPhotos = pgTable('wound_photos', {
  id: serial('id').primaryKey(),
  childId: integer('child_id')
    .references(() => children.id, { onDelete: 'cascade' })
    .notNull(),
  careLogId: integer('care_log_id').references(() => careLogs.id, {
    onDelete: 'set null',
  }),
  photoKind: text('photo_kind').notNull().default('wound'), // 'wound' | 'secret_date'
  isLocked: boolean('is_locked').notNull().default(false),
  storagePath: text('storage_path').notNull(),
  mimeType: text('mime_type').notNull(),
  capturedAt: timestamp('captured_at', { withTimezone: true }).notNull(),
  uploadedAt: timestamp('uploaded_at', { withTimezone: true }).defaultNow().notNull(),
  uploadedBy: integer('uploaded_by')
    .references(() => profiles.id, { onDelete: 'restrict' })
    .notNull(),
  notes: text('notes').notNull().default(''),
});

export const woundPhotoBlobs = pgTable('wound_photo_blobs', {
  id: serial('id').primaryKey(),
  photoId: integer('photo_id')
    .references(() => woundPhotos.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  dataBase64: text('data_base64').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const notificationSubscriptions = pgTable('notification_subscriptions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  endpoint: text('endpoint').notNull().unique(),
  subscriptionData: text('subscription_data').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const notificationLogs = pgTable('notification_logs', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'cascade' })
    .notNull(),
  medicationId: integer('medication_id').references(() => medications.id, {
    onDelete: 'cascade',
  }),
  careActivityId: integer('care_activity_id').references(() => careActivities.id, {
    onDelete: 'cascade',
  }),
  doseLogId: integer('dose_log_id').references(() => doseLogs.id, {
    onDelete: 'set null',
  }),
  reminderType: text('reminder_type').notNull(), // 'due' | 'overdue' | 'care'
  scheduledAt: text('scheduled_at').notNull(),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  status: text('status').notNull(), // 'pending' | 'sent' | 'cancelled' | 'failed'
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  familyGroupId: integer('family_group_id')
    .references(() => familyGroups.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => profiles.id, { onDelete: 'restrict' })
    .notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: integer('entity_id'),
  description: text('description').notNull(),
  metadata: text('metadata'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const systemConfig = pgTable('system_config', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const familyGroupsRelations = relations(familyGroups, ({ many }) => ({
  members: many(familyMembers),
  children: many(children),
  auditLogs: many(auditLogs),
  invitations: many(familyInvitations),
}));

export const medicationsRelations = relations(medications, ({ many }) => ({
  schedules: many(medicationSchedules),
  doseLogs: many(doseLogs),
}));
