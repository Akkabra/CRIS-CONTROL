import crypto from 'crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { systemConfig } from '../db/schema.ts';

const runtimeFallbackSecret = crypto.randomBytes(32).toString('hex');
let dbPersistedSecret: string | null = null;
let initPromise: Promise<void> | null = null;

export function initPhotoSigningSecret(): Promise<void> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const envSecret = process.env['PHOTO_SIGNING_SECRET']?.trim();
    if (envSecret && envSecret.length >= 16) {
      dbPersistedSecret = envSecret;
      return;
    }

    try {
      const existing = await db
        .select()
        .from(systemConfig)
        .where(eq(systemConfig.key, 'photo_signing_secret'))
        .limit(1);

      if (existing[0]?.value && existing[0].value.length >= 16) {
        dbPersistedSecret = existing[0].value;
        return;
      }

      const generated = crypto.randomBytes(32).toString('hex');
      await db
        .insert(systemConfig)
        .values({
          key: 'photo_signing_secret',
          value: generated,
        })
        .onConflictDoNothing();

      const reloaded = await db
        .select()
        .from(systemConfig)
        .where(eq(systemConfig.key, 'photo_signing_secret'))
        .limit(1);

      dbPersistedSecret = reloaded[0]?.value || generated;
    } catch (error) {
      console.error('Could not persist photo signing secret in DB, using runtime secret:', error);
    }
  })();

  return initPromise;
}

function getSigningSecret(): string {
  const envSecret = process.env['PHOTO_SIGNING_SECRET']?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;
  return dbPersistedSecret || runtimeFallbackSecret;
}

export function signPhotoUrl(photoId: number, ttlSeconds = 300): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${photoId}:${exp}`;
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('hex');
  return `/api/photos/signed/${photoId}?exp=${exp}&sig=${sig}`;
}

export function verifySignedPhotoToken(
  photoId: number,
  expParam: string | undefined,
  sigParam: string | undefined,
): boolean {
  if (!expParam || !sigParam) return false;
  const exp = Number(expParam);
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
    return false;
  }
  const payload = `${photoId}:${exp}`;
  const expected = crypto
    .createHmac('sha256', getSigningSecret())
    .update(payload)
    .digest('hex');

  const sigBuf = Buffer.from(sigParam, 'utf8');
  const expBuf = Buffer.from(expected, 'utf8');
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}
