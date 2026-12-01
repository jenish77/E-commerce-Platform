import { Request, Response } from 'express';
import { env } from '../../config/env';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/apiResponse';
import * as authService from './auth.service';

const setRefreshCookie = (res: Response, refreshToken: string): void => {
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
};

const extractSessionMeta = (req: Request) => ({
  userAgent: req.get('user-agent'),
  ip: req.ip,
});

export const register = asyncHandler(async (req: Request, res: Response) => {
  const guestId = req.body.guestId ?? req.guestId ?? req.cookies?.guestId;
  const result = await authService.registerCustomer({
    name: req.body.name,
    email: req.body.email,
    password: req.body.password,
    guestId: typeof guestId === 'string' ? guestId : undefined,
    meta: extractSessionMeta(req),
  });

  setRefreshCookie(res, result.refreshToken);
  if (result.cartMerged) {
    res.clearCookie('guestId');
  }

  return sendSuccess(res, 201, 'Customer registered successfully', result);
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const guestId = req.body.guestId ?? req.guestId ?? req.cookies?.guestId;
  const result = await authService.loginUser({
    email: req.body.email,
    password: req.body.password,
    guestId: typeof guestId === 'string' ? guestId : undefined,
    meta: extractSessionMeta(req),
  });

  setRefreshCookie(res, result.refreshToken);
  if (result.cartMerged) {
    res.clearCookie('guestId');
  }

  return sendSuccess(res, 200, 'Login successful', result);
});

export const refreshToken = asyncHandler(async (req: Request, res: Response) => {
  const token = req.body.refreshToken ?? req.cookies?.refreshToken;
  const result = await authService.refreshAuthTokens(token, extractSessionMeta(req));

  setRefreshCookie(res, result.refreshToken);
  return sendSuccess(res, 200, 'Tokens refreshed successfully', result);
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  await authService.logoutUser(
    req.user!.userId,
    req.user!.sessionId,
    Boolean(req.body?.allSessions)
  );

  res.clearCookie('refreshToken');
  return sendSuccess(res, 200, 'Logged out successfully', null);
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const user = await authService.getCurrentUser(req.user!.userId);
  return sendSuccess(res, 200, 'Profile retrieved successfully', user);
});
