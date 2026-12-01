import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CORS_ORIGIN: z.string().default('*'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/ecommerce_platform'),

  ACCESS_TOKEN_SECRET: z.string().min(16, 'ACCESS_TOKEN_SECRET must be at least 16 characters'),
  ACCESS_TOKEN_EXPIRES_IN: z.string().default('15m'),
  REFRESH_TOKEN_SECRET: z.string().min(16, 'REFRESH_TOKEN_SECRET must be at least 16 characters'),
  REFRESH_TOKEN_EXPIRES_IN: z.string().default('7d'),

  ADMIN_NAME: z.string().min(2).default('Platform Admin'),
  ADMIN_EMAIL: z.string().email().default('admin@ecommerce.local'),
  ADMIN_PASSWORD: z.string().min(8).default('Admin@123456'),

  STRIPE_SECRET_KEY: z.string().default('sk_test_placeholder_key'),
  STRIPE_WEBHOOK_SECRET: z.string().default('whsec_placeholder_secret'),
  STRIPE_SUCCESS_URL: z
    .string()
    .url()
    .default('http://localhost:3000/checkout/success?session_id={CHECKOUT_SESSION_ID}'),
  STRIPE_CANCEL_URL: z.string().url().default('http://localhost:3000/checkout/cancel'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  throw new Error('Environment validation failed. Check your .env configuration.');
}

export const env = parsed.data;
