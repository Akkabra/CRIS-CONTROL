import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const xFirebaseAuth = req.headers['x-firebase-auth'];
  const customToken =
    typeof xFirebaseAuth === 'string'
      ? xFirebaseAuth.trim()
      : Array.isArray(xFirebaseAuth)
        ? (xFirebaseAuth[0] || '').trim()
        : '';

  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : '';

  const token = customToken || bearerToken;
  if (!token) {
    res.status(401).json({ error: 'No autorizado: falta el token de sesión' });
    return;
  }

  try {
    req.user = await adminAuth.verifyIdToken(token);
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'No autorizado: sesión inválida o expirada' });
  }
};
