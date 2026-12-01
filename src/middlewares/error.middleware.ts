import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import Stripe from 'stripe';
import { ZodError } from 'zod';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';

interface MongoDuplicateError extends Error {
  code: number;
  keyPattern?: Record<string, number>;
  keyValue?: Record<string, unknown>;
}

export const notFoundHandler = (req: Request, _res: Response, next: NextFunction): void => {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));
};

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): Response => {
  let statusCode = 500;
  let message = 'Internal server error';
  let code = 'INTERNAL_ERROR';
  let details: unknown;

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    message = err.message;
    code = err.code;
    details = err.details;
  } else if (err instanceof ZodError) {
    statusCode = 400;
    message = 'Validation failed';
    code = 'VALIDATION_ERROR';
    details = err.errors.map((issue) => ({
      path: issue.path.join('.'),
      message: issue.message,
    }));
  } else if (err instanceof jwt.TokenExpiredError) {
    statusCode = 401;
    message = 'Token has expired. Please log in or refresh your token.';
    code = 'TOKEN_EXPIRED';
  } else if (err instanceof jwt.JsonWebTokenError) {
    statusCode = 401;
    message = 'Invalid authentication token.';
    code = 'INVALID_TOKEN';
  } else if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = `Invalid ${err.path}: ${err.value}`;
    code = 'INVALID_ID';
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    message = 'Database validation failed';
    code = 'DB_VALIDATION_ERROR';
    details = Object.values(err.errors).map((e) => ({
      path: e.path,
      message: e.message,
    }));
  } else if (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as MongoDuplicateError).code === 11000
  ) {
    const dupErr = err as MongoDuplicateError;
    const fields = Object.keys(dupErr.keyPattern ?? dupErr.keyValue ?? {});
    statusCode = 409;
    message = fields.length
      ? `Duplicate value for ${fields.join(', ')}`
      : 'Resource already exists';
    code = 'DUPLICATE_KEY';
  } else if (err instanceof Stripe.errors.StripeError) {
    statusCode = err.statusCode || 502;
    message = err.message || 'Payment gateway error';
    code = err.code || 'STRIPE_ERROR';
  } else if (err instanceof SyntaxError && 'body' in err) {
    statusCode = 400;
    message = 'Malformed JSON request body';
    code = 'INVALID_JSON';
  } else if (err instanceof Error) {
    message = env.NODE_ENV === 'production' ? 'Internal server error' : err.message;
  }

  if (statusCode >= 500 && env.NODE_ENV !== 'test') {
    console.error('[ErrorHandler]', err);
  }

  return res.status(statusCode).json({
    success: false,
    code,
    message,
    ...(details !== undefined ? { details } : {}),
    ...(env.NODE_ENV === 'development' && err instanceof Error ? { stack: err.stack } : {}),
  });
};
