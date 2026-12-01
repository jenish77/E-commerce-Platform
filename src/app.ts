import compression from 'compression';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import { env } from './config/env';
import { swaggerSpec } from './config/swagger';
import { auditMiddleware } from './middlewares/audit.middleware';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware';
import { authRoutes } from './modules/auth/auth.routes';
import { cartRoutes } from './modules/cart/cart.routes';
import { stripeWebhook } from './modules/payment/payment.controller';
import { orderRoutes, paymentRoutes } from './modules/payment/payment.routes';
import { productRoutes } from './modules/product/product.routes';

export const createApp = () => {
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(compression());
  app.use(cookieParser());

  // Stripe webhook requires the unparsed raw Buffer for signature verification
  app.post(
    '/api/v1/payments/webhook',
    express.raw({ type: 'application/json' }),
    stripeWebhook
  );

  app.use(express.json({ limit: '16kb' }));
  app.use(express.urlencoded({ extended: true, limit: '16kb' }));

  if (env.NODE_ENV !== 'test') {
    const apiLimiter = rateLimit({
      windowMs: 60 * 1000,
      max: 200,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many requests, please try again shortly.',
      },
    });

    const authLimiter = rateLimit({
      windowMs: 15 * 60 * 1000,
      max: 30,
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        code: 'AUTH_RATE_LIMIT_EXCEEDED',
        message: 'Too many authentication attempts, please try again later.',
      },
    });

    app.use('/api/v1', apiLimiter);
    app.use('/api/v1/auth', authLimiter);
  }

  app.use(auditMiddleware);

  app.get('/health', (_req, res) => {
    res.status(200).json({
      success: true,
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api-docs.json', (_req, res) => {
    res.status(200).json(swaggerSpec);
  });

  app.use(
    '/api-docs',
    (_req: Request, res: Response, next: NextFunction) => {
      res.removeHeader('Content-Security-Policy');
      next();
    },
    swaggerUi.serve,
    swaggerUi.setup(swaggerSpec, {
      explorer: true,
      customSiteTitle: 'E-Commerce Platform API Docs',
      swaggerOptions: {
        persistAuthorization: true,
      },
    })
  );

  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/products', productRoutes);
  app.use('/api/v1/cart', cartRoutes);
  app.use('/api/v1/payments', paymentRoutes);
  app.use('/api/v1/orders', orderRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
};
