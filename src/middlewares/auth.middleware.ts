import { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../config/jwt';
import { Session } from '../modules/auth/session.model';
import { AppError } from '../utils/AppError';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const extractBearerToken = (req: Request): string | null => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    return token || null;
  }
  if (req.cookies?.accessToken && typeof req.cookies.accessToken === 'string') {
    return req.cookies.accessToken;
  }
  return null;
};

const extractGuestId = (req: Request): string | undefined => {
  const headerGuestId = req.headers['x-guest-id'];
  const cookieGuestId = req.cookies?.guestId;
  const raw =
    typeof headerGuestId === 'string'
      ? headerGuestId.trim()
      : typeof cookieGuestId === 'string'
        ? cookieGuestId.trim()
        : undefined;

  if (raw && UUID_REGEX.test(raw)) {
    return raw;
  }
  return undefined;
};

const verifyTokenAndSession = async (token: string) => {
  const payload = verifyAccessToken(token);

  const session = await Session.findOne({
    tokenId: payload.sessionId,
    userId: payload.sub,
  })
    .select('_id expiresAt')
    .lean();

  if (!session) {
    throw new AppError(
      401,
      'Session has been logged out or does not exist. Please log in again.',
      'SESSION_REVOKED'
    );
  }

  if (session.expiresAt <= new Date()) {
    await Session.deleteOne({ _id: session._id });
    throw new AppError(401, 'Session has expired. Please log in again.', 'SESSION_EXPIRED');
  }

  return {
    userId: payload.sub,
    email: payload.email,
    role: payload.role,
    sessionId: payload.sessionId,
  };
};

const createAuthMiddleware =
  (missingMessage: string) =>
  async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const token = extractBearerToken(req);
    if (!token) {
      next(new AppError(401, missingMessage, 'AUTH_REQUIRED'));
      return;
    }

    try {
      req.user = await verifyTokenAndSession(token);
      req.guestId = extractGuestId(req);
      next();
    } catch (error) {
      next(error);
    }
  };

export const authenticate = createAuthMiddleware(
  'Authentication required. Please provide a valid access token.'
);

export const requirePaymentAuth = createAuthMiddleware(
  'Authentication required before payment. Please log in to complete checkout.'
);

export const optionalAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  req.guestId = extractGuestId(req);
  const token = extractBearerToken(req);

  if (!token) {
    next();
    return;
  }

  try {
    req.user = await verifyTokenAndSession(token);
    next();
  } catch (error) {
    next(error);
  }
};
