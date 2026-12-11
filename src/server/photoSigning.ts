import crypto from 'crypto';

const runtimeFallbackSecret = crypto.randomBytes(32).toString('hex');

function getSigningSecret(): string {
  const envSecret = process.env['PHOTO_SIGNING_SECRET']?.trim();
  return envSecret && envSecret.length >= 16 ? envSecret : runtimeFallbackSecret;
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
