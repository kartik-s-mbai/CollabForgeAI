import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { getServerConfig } from './config.ts';

function sha256Buffer(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

export function isTeamProtectionEnabled(): boolean {
  return getServerConfig().teamAccessPasscode.length > 0;
}

export function verifyTeamPasscode(candidate: string): boolean {
  const expected = getServerConfig().teamAccessPasscode;
  if (!expected) return true;
  if (typeof candidate !== 'string' || !candidate) return false;
  return crypto.timingSafeEqual(sha256Buffer(candidate), sha256Buffer(expected));
}

export function issueSessionToken(): string {
  const { sessionSecret } = getServerConfig();
  const payload = Buffer.from(
    JSON.stringify({
      iat: Date.now(),
      exp: Date.now() + 12 * 60 * 60 * 1000,
      nonce: crypto.randomBytes(8).toString('hex'),
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', sessionSecret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): boolean {
  const { sessionSecret } = getServerConfig();
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', sessionSecret)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return false;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return false;

  try {
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as { exp?: number };
    return typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

export function requireTeamAccess(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!isTeamProtectionEnabled()) {
    next();
    return;
  }

  const authHeader = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  if (!match || !verifySessionToken(match[1])) {
    res.status(401).json({
      error:
        'Team access passcode required. Enter your team passcode to unlock CollabForgeAI workflows.',
      code: 'UNAUTHORIZED',
      retryable: false,
    });
    return;
  }

  next();
}
