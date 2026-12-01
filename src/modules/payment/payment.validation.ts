import { z } from 'zod';

const objectIdSchema = z
  .string({ required_error: 'Order ID is required' })
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid order ID format');

export const createPaymentSchema = z.object({
  body: z
    .object({
      guestId: z.string().uuid('Invalid guestId format').optional(),
      successUrl: z.string().url('Invalid successUrl').optional(),
      cancelUrl: z.string().url('Invalid cancelUrl').optional(),
    })
    .default({}),
});

export const orderIdParamSchema = z.object({
  params: z.object({
    orderId: objectIdSchema,
  }),
});

export const listOrdersSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  }),
});
