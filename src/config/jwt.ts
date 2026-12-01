import crypto from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from './env';
import type { UserRole } from '../types/express';

export interface AccessTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  sessionId: string;
  type: 'access';
}

export interface RefreshTokenPayload {
  sub: string;
  tokenId: string;
  type: 'refresh';
}

export const parseDurationMs = (duration: string, fallbackMs: number): number => {
  const match = /^(\d+)(s|m|h|d)$/i.exec(duration.trim());
  if (!match) return fallbackMs;

  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * multipliers[unit];
};

export const signAccessToken = (payload: Omit<AccessTokenPayload, 'type'>): string => {
  const options: SignOptions = {
    expiresIn: env.ACCESS_TOKEN_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign({ ...payload, type: 'access' }, env.ACCESS_TOKEN_SECRET, options);
};

export const signRefreshToken = (
  userId: string,
  tokenId: string = crypto.randomUUID()
): { token: string; tokenId: string } => {
  const options: SignOptions = {
    expiresIn: env.REFRESH_TOKEN_EXPIRES_IN as SignOptions['expiresIn'],
  };
  const token = jwt.sign(
    { sub: userId, tokenId, type: 'refresh' } satisfies RefreshTokenPayload,
    env.REFRESH_TOKEN_SECRET,
    options
  );
  return { token, tokenId };
};

export const verifyAccessToken = (token: string): AccessTokenPayload => {
  const decoded = jwt.verify(token, env.ACCESS_TOKEN_SECRET) as AccessTokenPayload;
  if (decoded.type !== 'access' || !decoded.sub || !decoded.role || !decoded.sessionId) {
    throw new jwt.JsonWebTokenError('Invalid access token payload');
  }
  return decoded;
};

export const verifyRefreshToken = (token: string): RefreshTokenPayload => {
  const decoded = jwt.verify(token, env.REFRESH_TOKEN_SECRET) as RefreshTokenPayload;
  if (decoded.type !== 'refresh' || !decoded.sub || !decoded.tokenId) {
    throw new jwt.JsonWebTokenError('Invalid refresh token payload');
  }
  return decoded;
};

export const hashToken = (token: string): string => {
  return crypto.createHash('sha256').update(token).digest('hex');
};
