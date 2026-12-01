export type UserRole = 'customer' | 'admin';

export interface AuthUser {
  userId: string;
  email: string;
  role: UserRole;
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      guestId?: string;
    }
  }
}

export {};
