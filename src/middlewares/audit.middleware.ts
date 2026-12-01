import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { AuditLog } from '../modules/audit/audit.model';

/**
 * Non-blocking audit logger that records mutating requests after the HTTP response finishes.
 * Uses setImmediate so it never adds latency to API responses.
 */
export const auditMiddleware = (req: Request, res: Response, next: NextFunction): void => {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }

  const start = process.hrtime.bigint();

  res.on('finish', () => {
    if (mongoose.connection.readyState !== 1) return;

    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    const entry = {
      method: req.method,
      path: req.originalUrl.split('?')[0],
      statusCode: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      userId: req.user?.userId,
      role: req.user?.role,
      guestId: req.guestId,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    };

    setImmediate(() => {
      AuditLog.create(entry).catch(() => {
        // Swallow audit persistence errors so they never affect main app availability
      });
    });
  });

  next();
};
