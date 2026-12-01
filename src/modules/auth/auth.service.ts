import { env } from '../../config/env';
import {
  hashToken,
  parseDurationMs,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../../config/jwt';
import { AppError } from '../../utils/AppError';
import { mergeGuestCartToUser } from '../cart/cart.service';
import { Session } from './session.model';
import { IUser, User } from './user.model';

const DEFAULT_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: 'customer' | 'admin';
  isActive: boolean;
  createdAt: Date;
}

export interface AuthResult {
  user: SafeUser;
  accessToken: string;
  refreshToken: string;
  cartMerged: boolean;
}

interface SessionMetadata {
  userAgent?: string;
  ip?: string;
}

const toSafeUser = (user: IUser): SafeUser => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  role: user.role,
  isActive: user.isActive,
  createdAt: user.createdAt,
});

const getSessionExpiryDate = (): Date => {
  const ttlMs = parseDurationMs(env.REFRESH_TOKEN_EXPIRES_IN, DEFAULT_SESSION_TTL_MS);
  return new Date(Date.now() + ttlMs);
};

const createSessionAndIssueTokens = async (
  user: IUser,
  meta: SessionMetadata = {}
): Promise<{ accessToken: string; refreshToken: string }> => {
  const { token: refreshToken, tokenId } = signRefreshToken(String(user._id));
  const expiresAt = getSessionExpiryDate();

  await Session.create({
    userId: user._id,
    tokenId,
    refreshTokenHash: hashToken(refreshToken),
    userAgent: meta.userAgent,
    ip: meta.ip,
    expiresAt,
  });

  const accessToken = signAccessToken({
    sub: String(user._id),
    email: user.email,
    role: user.role,
    sessionId: tokenId,
  });

  return { accessToken, refreshToken };
};

export const registerCustomer = async (params: {
  name: string;
  email: string;
  password: string;
  guestId?: string;
  meta?: SessionMetadata;
}): Promise<AuthResult> => {
  const existing = await User.exists({ email: params.email });
  if (existing) {
    throw new AppError(409, 'An account with this email already exists.', 'EMAIL_ALREADY_EXISTS');
  }

  const user = await User.create({
    name: params.name,
    email: params.email,
    password: params.password,
    role: 'customer',
  });

  const tokens = await createSessionAndIssueTokens(user, params.meta);
  const mergedCart = await mergeGuestCartToUser(params.guestId, String(user._id));

  return {
    user: toSafeUser(user),
    ...tokens,
    cartMerged: Boolean(mergedCart),
  };
};

export const loginUser = async (params: {
  email: string;
  password: string;
  guestId?: string;
  meta?: SessionMetadata;
}): Promise<AuthResult> => {
  const user = await User.findOne({ email: params.email }).select('+password');
  if (!user) {
    throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    throw new AppError(403, 'Account is deactivated. Please contact support.', 'ACCOUNT_DISABLED');
  }

  const isPasswordValid = await user.comparePassword(params.password);
  if (!isPasswordValid) {
    throw new AppError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  // Remove any expired sessions for this user opportunistically
  await Session.deleteMany({ userId: user._id, expiresAt: { $lte: new Date() } });

  const tokens = await createSessionAndIssueTokens(user, params.meta);
  const mergedCart = await mergeGuestCartToUser(params.guestId, String(user._id));

  return {
    user: toSafeUser(user),
    ...tokens,
    cartMerged: Boolean(mergedCart),
  };
};

export const refreshAuthTokens = async (
  rawRefreshToken: string,
  meta: SessionMetadata = {}
): Promise<{ accessToken: string; refreshToken: string; user: SafeUser }> => {
  if (!rawRefreshToken) {
    throw new AppError(401, 'Refresh token is required.', 'REFRESH_TOKEN_REQUIRED');
  }

  const payload = verifyRefreshToken(rawRefreshToken);
  const user = await User.findById(payload.sub);

  if (!user || !user.isActive) {
    throw new AppError(401, 'User account not found or inactive.', 'INVALID_REFRESH_TOKEN');
  }

  const incomingHash = hashToken(rawRefreshToken);
  const session = await Session.findOne({
    userId: user._id,
    tokenId: payload.tokenId,
    refreshTokenHash: incomingHash,
  });

  if (!session) {
    // Possible token reuse or already logged out: remove all sessions for safety
    await Session.deleteMany({ userId: user._id });
    throw new AppError(401, 'Session is invalid or logged out.', 'INVALID_REFRESH_TOKEN');
  }

  if (session.expiresAt <= new Date()) {
    await Session.deleteOne({ _id: session._id });
    throw new AppError(401, 'Session has expired. Please log in again.', 'SESSION_EXPIRED');
  }

  // Rotate tokenId & refreshTokenHash on the session document
  const { token: newRefreshToken, tokenId: newTokenId } = signRefreshToken(String(user._id));
  session.tokenId = newTokenId;
  session.refreshTokenHash = hashToken(newRefreshToken);
  session.expiresAt = getSessionExpiryDate();
  if (meta.userAgent) session.userAgent = meta.userAgent;
  if (meta.ip) session.ip = meta.ip;
  await session.save();

  const accessToken = signAccessToken({
    sub: String(user._id),
    email: user.email,
    role: user.role,
    sessionId: newTokenId,
  });

  return {
    user: toSafeUser(user),
    accessToken,
    refreshToken: newRefreshToken,
  };
};

export const logoutUser = async (
  userId: string,
  sessionId: string,
  allSessions = false
): Promise<void> => {
  if (allSessions) {
    await Session.deleteMany({ userId });
    return;
  }

  await Session.deleteOne({ userId, tokenId: sessionId });
};

export const getCurrentUser = async (userId: string): Promise<SafeUser> => {
  const user = await User.findById(userId).lean();
  if (!user) {
    throw new AppError(404, 'User not found.', 'USER_NOT_FOUND');
  }

  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
};
