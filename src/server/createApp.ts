import crypto from 'crypto';
import express from 'express';
import { ensureDatabaseSchema } from '../db/ensureSchema.ts';
import {
  getDatabaseConfigError,
  getDatabaseProvider,
  hasDatabaseConfig,
} from '../db/index.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  acceptInvitation,
  acceptSecretDate,
  annotateDoseCorrection,
  configureMedication,
  createFamilySpace,
  createInvitation,
  createMedication,
  deleteWoundPhoto,
  getBootstrapState,
  getOrCreateProfile,
  getSignedPhotoBlob,
  registerCareLog,
  registerDose,
  removePushSubscription,
  savePushSubscription,
  ServiceError,
  updateSettings,
  uploadWoundPhoto,
} from './familyService.ts';
import {
  initPhotoSigningSecret,
  verifySignedPhotoToken,
} from './photoSigning.ts';
import { getVapidKeys, runReminderSweep, sendTestPushNotification } from './push.ts';

function handleRouteError(res: express.Response, error: unknown) {
  if (error instanceof ServiceError) {
    res.status(error.statusCode).json({ error: error.message, details: error.details });
    return;
  }
  console.error('API route error:', error);
  res.status(500).json({ error: 'Ocurrió un error al procesar la solicitud. Intenta de nuevo.' });
}

export function createApiApp(): express.Express {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  app.use('/api', (req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      console.log(`[API] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start}ms)`);
    });
    next();
  });

  app.get('/api/health', async (_req, res) => {
    const configError = getDatabaseConfigError();
    const provider = getDatabaseProvider();
    if (configError || !hasDatabaseConfig()) {
      res.status(503).json({
        ok: false,
        db: 'unconfigured',
        provider,
        error: configError || 'Falta configurar la variable DATABASE_URL de Neon.',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    try {
      await ensureDatabaseSchema();
      res.json({ ok: true, db: 'connected', provider, timestamp: new Date().toISOString() });
    } catch (error) {
      console.error('Health DB check failed:', error);
      res.status(503).json({
        ok: false,
        db: 'error',
        provider,
        error: 'No pudimos conectar con la base de datos PostgreSQL.',
        timestamp: new Date().toISOString(),
      });
    }
  });

  // Ensure DB schema exists before any data-backed API route runs (for fresh Neon DBs)
  app.use('/api', async (req, res, next) => {
    if (req.path === '/health') {
      next();
      return;
    }
    const configError = getDatabaseConfigError();
    if (configError || !hasDatabaseConfig()) {
      res.status(503).json({
        error:
          configError ||
          'Falta configurar DATABASE_URL de Neon en las variables de entorno para conectar la base de datos.',
      });
      return;
    }
    try {
      await ensureDatabaseSchema();
      next();
    } catch (error) {
      console.error('Database schema initialization failed:', error);
      res.status(503).json({
        error:
          'No se pudo conectar con la base de datos Neon. Verifica DATABASE_URL e intenta de nuevo.',
      });
    }
  });

  app.get('/api/bootstrap', requireAuth, async (req: AuthRequest, res) => {
    try {
      await initPhotoSigningSecret();
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
      const state = await getBootstrapState(uid, email, name);
      res.json(state);
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.post('/api/family/create', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateProfile(
        req.user!.uid,
        req.user!.email ?? '',
        typeof req.user!.name === 'string' ? req.user!.name : undefined,
      );
      const { fullName, role, childName, childBirthDate, treatmentStartDate, timezone } = req.body ?? {};
      if (!fullName || typeof fullName !== 'string') {
        res.status(400).json({ error: 'Ingresa tu nombre para continuar.' });
        return;
      }
      if (role !== 'papa' && role !== 'mama') {
        res.status(400).json({ error: 'Selecciona tu rol (Papá o Mamá).' });
        return;
      }
      const group = await createFamilySpace({
        profileId: profile.id,
        fullName,
        role,
        childName: typeof childName === 'string' && childName.trim() ? childName : 'Cristopher',
        childBirthDate: typeof childBirthDate === 'string' ? childBirthDate : undefined,
        treatmentStartDate: typeof treatmentStartDate === 'string' ? treatmentStartDate : undefined,
        timezone: typeof timezone === 'string' ? timezone : 'America/Bogota',
      });
      res.json({ group });
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.post('/api/family/invitations', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email ?? '');
      const invitedRole =
        req.body?.invitedRole === 'papa' || req.body?.invitedRole === 'mama'
          ? req.body.invitedRole
          : 'cuidador';
      const invitedEmail =
        typeof req.body?.invitedEmail === 'string' ? req.body.invitedEmail : undefined;
      const invitation = await createInvitation(profile.id, invitedRole, invitedEmail);
      res.json({ invitation });
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.post('/api/family/invitations/accept', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateProfile(
        req.user!.uid,
        req.user!.email ?? '',
        typeof req.user!.name === 'string' ? req.user!.name : undefined,
      );
      const { token, fullName } = req.body ?? {};
      if (!token || typeof token !== 'string') {
        res.status(400).json({ error: 'Falta el código o enlace de invitación.' });
        return;
      }
      const result = await acceptInvitation({
        profileId: profile.id,
        profileEmail: profile.email,
        fullName: typeof fullName === 'string' && fullName.trim() ? fullName : profile.fullName,
        token,
      });
      res.json(result);
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.put('/api/medications/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const medicationId = Number(req.params['id']);
      if (!Number.isInteger(medicationId)) {
        res.status(400).json({ error: 'Identificador de medicamento inválido.' });
        return;
      }
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email ?? '');
      const body = req.body ?? {};
      await configureMedication({
        profileId: profile.id,
        medicationId,
        name: String(body.name || ''),
        presentation: String(body.presentation || ''),
        dose: String(body.dose || ''),
        unit: String(body.unit || 'ml'),
        frequency: Number(body.frequency || 1),
        durationDays: Number(body.durationDays || 1),
        startDate: String(body.startDate || ''),
        instructions: String(body.instructions || ''),
        scheduledTimes: Array.isArray(body.scheduledTimes) ? body.scheduledTimes.map(String) : [],
        active: Boolean(body.active),
      });
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.post('/api/medications', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email ?? '');
      const body = req.body ?? {};
      const med = await createMedication({
        profileId: profile.id,
        name: String(body.name || ''),
        presentation: String(body.presentation || ''),
        dose: String(body.dose || ''),
        unit: String(body.unit || 'ml'),
        durationDays: Number(body.durationDays || 1),
        startDate: String(body.startDate || ''),
        instructions: String(body.instructions || ''),
        scheduledTimes: Array.isArray(body.scheduledTimes) ? body.scheduledTimes.map(String) : [],
      });
      res.json({ medication: med });
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.post('/api/doses/register', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email ?? '');
      const body = req.body ?? {};
      const medicationId = Number(body.medicationId);
      const scheduledAt = String(body.scheduledAt || '');
      const status = body.status;
      if (!Number.isInteger(medicationId) || !scheduledAt) {
        res.status(400).json({ error: 'Datos de dosis incompletos.' });
        return;
      }
      if (status !== 'administered' && status !== 'omitted' && status !== 'delayed') {
        res.status(400).json({ error: 'Estado de dosis inválido.' });
        return;
      }
      const log = await registerDose({
        profileId: profile.id,
        medicationId,
        scheduledAt,
        status,
        notes: typeof body.notes === 'string' ? body.notes : '',
        administeredAtIso: typeof body.administeredAtIso === 'string' ? body.administeredAtIso : undefined,
      });
      res.json({ doseLog: log });
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.post('/api/doses/:id/annotate', requireAuth, async (req: AuthRequest, res) => {
    try {
      const doseLogId = Number(req.params['id']);
      if (!Number.isInteger(doseLogId)) {
        res.status(400).json({ error: 'Identificador inválido.' });
        return;
      }
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email ?? '');
      const correctionNote = String(req.body?.correctionNote || '').trim();
      if (!correctionNote) {
        res.status(400).json({ error: 'Escribe la nota aclaratoria.' });
        return;
      }
      await annotateDoseCorrection({
        profileId: profile.id,
        doseLogId,
        correctionNote,
      });
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.post('/api/care/register', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email ?? '');
      const body = req.body ?? {};
      const careActivityId = Number(body.careActivityId);
      if (!Number.isInteger(careActivityId)) {
        res.status(400).json({ error: 'Actividad inválida.' });
        return;
      }
      const log = await registerCareLog({
        profileId: profile.id,
        careActivityId,
        completedAtIso: typeof body.completedAtIso === 'string' ? body.completedAtIso : undefined,
        observations: typeof body.observations === 'string' ? body.observations : '',
        photoDataBase64: typeof body.photoDataBase64 === 'string' ? body.photoDataBase64 : undefined,
        photoMimeType: typeof body.photoMimeType === 'string' ? body.photoMimeType : undefined,
        photoNotes: typeof body.photoNotes === 'string' ? body.photoNotes : undefined,
      });
      res.json({ careLog: log });
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.post('/api/photos', requireAuth, async (req: AuthRequest, res) => {
    try {
      await initPhotoSigningSecret();
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email ?? '');
      const body = req.body ?? {};
      const photo = await uploadWoundPhoto({
        profileId: profile.id,
        careLogId: body.careLogId ? Number(body.careLogId) : null,
        dataBase64: String(body.dataBase64 || ''),
        mimeType: String(body.mimeType || 'image/jpeg'),
        notes: typeof body.notes === 'string' ? body.notes : '',
        capturedAtIso: typeof body.capturedAtIso === 'string' ? body.capturedAtIso : undefined,
      });
      res.json({ photo });
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.post('/api/family/secret-date', requireAuth, async (req: AuthRequest, res) => {
    try {
      await initPhotoSigningSecret();
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email ?? '');
      const body = req.body ?? {};
      const result = await acceptSecretDate({
        profileId: profile.id,
        dataBase64: String(body.dataBase64 || ''),
        mimeType: String(body.mimeType || 'image/png'),
      });
      res.json(result);
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.delete('/api/photos/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const photoId = Number(req.params['id']);
      if (!Number.isInteger(photoId) || photoId <= 0) {
        res.status(400).json({ error: 'Identificador de fotografía inválido.' });
        return;
      }
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email ?? '');
      await deleteWoundPhoto({ profileId: profile.id, photoId });
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.get('/api/photos/signed/:id', async (req, res) => {
    try {
      await initPhotoSigningSecret();
      const photoId = Number(req.params['id']);
      if (!Number.isInteger(photoId)) {
        res.status(400).send('Invalid photo ID');
        return;
      }
      const exp = typeof req.query['exp'] === 'string' ? req.query['exp'] : undefined;
      const sig = typeof req.query['sig'] === 'string' ? req.query['sig'] : undefined;
      if (!verifySignedPhotoToken(photoId, exp, sig)) {
        res.status(403).send('Enlace expirado o no autorizado');
        return;
      }
      const row = await getSignedPhotoBlob(photoId);
      if (!row) {
        res.status(404).send('Fotografía no encontrada');
        return;
      }
      const buffer = Buffer.from(row.blob.dataBase64, 'base64');
      res.setHeader('Content-Type', row.photo.mimeType);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.send(buffer);
    } catch (error) {
      console.error('Error serving signed photo:', error);
      res.status(500).send('Error al cargar fotografía');
    }
  });

  app.put('/api/settings', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email ?? '');
      const body = req.body ?? {};
      await updateSettings({
        profileId: profile.id,
        fullName: typeof body.fullName === 'string' ? body.fullName : undefined,
        notificationsEnabled:
          typeof body.notificationsEnabled === 'boolean' ? body.notificationsEnabled : undefined,
        medNotificationsEnabled:
          typeof body.medNotificationsEnabled === 'boolean'
            ? body.medNotificationsEnabled
            : undefined,
        careNotificationsEnabled:
          typeof body.careNotificationsEnabled === 'boolean'
            ? body.careNotificationsEnabled
            : undefined,
        careReminderHour:
          typeof body.careReminderHour === 'number' ? body.careReminderHour : undefined,
        overdueReminderMinutes:
          typeof body.overdueReminderMinutes === 'number' ? body.overdueReminderMinutes : undefined,
        childName: typeof body.childName === 'string' ? body.childName : undefined,
        treatmentStartDate:
          typeof body.treatmentStartDate === 'string' ? body.treatmentStartDate : undefined,
        timezone: typeof body.timezone === 'string' ? body.timezone : undefined,
        careFrequencyDays:
          typeof body.careFrequencyDays === 'number' ? body.careFrequencyDays : undefined,
        careStartDate: typeof body.careStartDate === 'string' ? body.careStartDate : undefined,
      });
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.get('/api/push/vapid-public-key', requireAuth, async (_req, res) => {
    try {
      const keys = await getVapidKeys();
      res.json({ publicKey: keys.publicKey });
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.post('/api/push/subscribe', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email ?? '');
      await savePushSubscription(profile.id, req.body?.subscription);
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.post('/api/push/unsubscribe', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email ?? '');
      await removePushSubscription(
        profile.id,
        typeof req.body?.endpoint === 'string' ? req.body.endpoint : undefined,
      );
      res.json({ ok: true });
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.post('/api/push/test', requireAuth, async (req: AuthRequest, res) => {
    try {
      const profile = await getOrCreateProfile(req.user!.uid, req.user!.email ?? '');
      const childName =
        typeof req.body?.childName === 'string' && req.body.childName.trim()
          ? req.body.childName.trim()
          : 'Cristopher';
      const result = await sendTestPushNotification(profile.id, childName);
      res.json(result);
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.get('/api/cron/reminders', async (req, res) => {
    const cronSecret = process.env['CRON_SECRET']?.trim();
    if (cronSecret) {
      const authHeader = req.headers.authorization || '';
      const provided = authHeader.startsWith('Bearer ')
        ? authHeader.slice('Bearer '.length).trim()
        : '';
      const a = Buffer.from(provided, 'utf8');
      const b = Buffer.from(cronSecret, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(401).json({ error: 'No autorizado' });
        return;
      }
    }
    try {
      await runReminderSweep();
      res.json({ ok: true, timestamp: new Date().toISOString() });
    } catch (error) {
      handleRouteError(res, error);
    }
  });

  app.use('/api', (req, res) => {
    res.status(404).json({ error: `Ruta API no encontrada: ${req.method} ${req.originalUrl}` });
  });

  return app;
}
