export type CaregiverRole = 'papa' | 'mama' | 'cuidador';

export interface Profile {
  id: number;
  uid: string;
  fullName: string;
  email: string;
  notificationsEnabled: boolean;
  medNotificationsEnabled: boolean;
  careNotificationsEnabled: boolean;
  careReminderHour: number;
  overdueReminderMinutes: number;
  createdAt: string;
}

export interface FamilyGroup {
  id: number;
  name: string;
  timezone: string;
  treatmentStartDate: string;
  createdAt: string;
}

export interface FamilyMember {
  id: number;
  userId: number;
  fullName: string;
  email: string;
  role: CaregiverRole;
  notificationsEnabled: boolean;
  hasPushSubscription?: boolean;
  createdAt: string;
}

export interface ChildProfile {
  id: number;
  familyGroupId: number;
  name: string;
  birthDate: string | null;
  createdAt: string;
}

export interface MedicationSchedule {
  id: number;
  medicationId: number;
  scheduledTime: string; // HH:mm
  active: boolean;
}

export interface Medication {
  id: number;
  childId: number;
  name: string;
  presentation: string;
  dose: string;
  unit: string;
  frequency: number;
  durationDays: number;
  startDate: string;
  endDate: string;
  instructions: string;
  confirmedByParents: boolean;
  active: boolean;
  createdAt: string;
  schedules: MedicationSchedule[];
}

export interface DoseLog {
  id: number;
  medicationId: number;
  scheduledAt: string; // YYYY-MM-DDTHH:mm
  administeredAt: string | null;
  administeredBy: number;
  administeredByName: string;
  status: 'administered' | 'omitted' | 'delayed';
  notes: string;
  correctionNote: string | null;
  createdAt: string;
}

export interface CareActivity {
  id: number;
  childId: number;
  activityType: string;
  frequencyDays: number;
  startDate: string;
  nextDueDate: string;
  lastCompletedAt: string | null;
  active: boolean;
}

export interface CareLog {
  id: number;
  careActivityId: number;
  completedAt: string;
  completedBy: number;
  completedByName: string;
  observations: string;
  createdAt: string;
}

export interface WoundPhoto {
  id: number;
  childId: number;
  careLogId: number | null;
  photoKind: 'wound' | 'secret_date' | string;
  isLocked: boolean;
  mimeType: string;
  capturedAt: string;
  uploadedAt: string;
  uploadedBy: number;
  uploadedByName: string;
  notes: string;
  signedUrl: string;
}

export interface AuditLog {
  id: number;
  userId: number;
  userName: string;
  action: string;
  entityType: string;
  entityId: number | null;
  description: string;
  metadata: string | null;
  createdAt: string;
}

export interface FamilyInvitation {
  id: number;
  familyGroupId: number;
  token: string;
  shortCode: string | null;
  invitedEmail: string | null;
  invitedRole: string;
  createdBy: number;
  acceptedBy: number | null;
  expiresAt: string;
  createdAt: string;
}

export interface PendingEmailInvitation {
  id: number;
  token: string;
  shortCode: string | null;
  invitedRole: string;
  familyName: string;
  childName: string;
  invitedByName: string;
  expiresAt: string;
}

export interface NotificationLogItem {
  id: number;
  userId: number;
  medicationId: number | null;
  careActivityId: number | null;
  reminderType: string;
  scheduledAt: string;
  sentAt: string | null;
  status: string;
}

export interface FamilyState {
  group: FamilyGroup;
  myRole: CaregiverRole;
  members: FamilyMember[];
  child: ChildProfile;
  medications: Medication[];
  doseLogs: DoseLog[];
  careActivities: CareActivity[];
  careLogs: CareLog[];
  woundPhotos: WoundPhoto[];
  auditLogs: AuditLog[];
  invitations: FamilyInvitation[];
  notificationLogs: NotificationLogItem[];
  hasPushSubscription: boolean;
}

export interface BootstrapResponse {
  profile: Profile;
  family: FamilyState | null;
  pendingInvitations?: PendingEmailInvitation[];
}

export interface PendingSyncAction {
  id: string;
  type: 'register_dose' | 'register_care';
  endpoint: string;
  payload: Record<string, unknown>;
  label: string;
  createdAt: string;
}

export interface ComputedDoseSlot {
  medication: Medication;
  scheduledTime: string; // HH:mm
  scheduledAt: string; // YYYY-MM-DDTHH:mm
  doseLog: DoseLog | null;
  pendingOffline: PendingSyncAction | null;
  minutesDelta: number; // positive = in the future, negative = past due
  state: 'administered' | 'omitted' | 'delayed' | 'pending_sync' | 'due_soon' | 'overdue' | 'pending';
}
