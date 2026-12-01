import { z } from 'zod';

const objectIdSchema = z
  .string({ required_error: 'Product ID is required' })
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid product ID format');

const uuidSchema = z.string().uuid('Invalid guestId format');

export const addToCartSchema = z.object({
  body: z.object({
    productId: objectIdSchema,
    quantity: z.coerce
      .number({ invalid_type_error: 'Quantity must be a number' })
      .int('Quantity must be an integer')
      .min(1, 'Quantity must be at least 1')
      .max(100, 'Cannot add more than 100 units at once')
      .default(1),
  }),
});

export const updateCartItemSchema = z.object({
  params: z.object({
    productId: objectIdSchema,
  }),
  body: z.object({
    quantity: z.coerce
      .number({ required_error: 'Quantity is required' })
      .int('Quantity must be an integer')
      .min(0, 'Quantity cannot be negative')
      .max(100, 'Quantity cannot exceed 100'),
  }),
});

export const removeCartItemSchema = z.object({
  params: z.object({
    productId: objectIdSchema,
  }),
  query: z
    .object({
      all: z.enum(['true', 'false']).optional(),
      quantity: z.coerce
        .number({ invalid_type_error: 'Quantity must be a number' })
        .int('Quantity must be an integer')
        .min(1, 'Quantity must be at least 1')
        .max(100, 'Quantity cannot exceed 100')
        .optional(),
    })
    .default({}),
});

export const mergeCartSchema = z.object({
  body: z.object({
    guestId: uuidSchema.optional(),
  }),
});
