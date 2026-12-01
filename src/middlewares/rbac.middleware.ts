import { NextFunction, Request, Response } from 'express';
import type { UserRole } from '../types/express';
import { AppError } from '../utils/AppError';

export const authorize = (...allowedRoles: UserRole[]) => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'Authentication required.', 'AUTH_REQUIRED'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'You do not have permission to perform this action.',
          'FORBIDDEN'
        )
      );
      return;
    }

    next();
  };
};
