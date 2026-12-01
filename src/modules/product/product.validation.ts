import { z } from 'zod';

const objectIdSchema = z
  .string({ required_error: 'Product ID is required' })
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid product ID format');

export const createProductSchema = z.object({
  body: z.object({
    name: z
      .string({ required_error: 'Product name is required' })
      .trim()
      .min(2, 'Product name must be at least 2 characters')
      .max(160, 'Product name must not exceed 160 characters'),
    description: z
      .string({ required_error: 'Description is required' })
      .trim()
      .min(5, 'Description must be at least 5 characters')
      .max(4000, 'Description must not exceed 4000 characters'),
    price: z.coerce
      .number({ required_error: 'Price is required', invalid_type_error: 'Price must be a number' })
      .positive('Price must be greater than 0')
      .max(1_000_000, 'Price exceeds maximum allowed value'),
    currency: z
      .string()
      .trim()
      .length(3, 'Currency must be a 3-letter ISO code')
      .toLowerCase()
      .default('usd'),
    category: z
      .string({ required_error: 'Category is required' })
      .trim()
      .min(2, 'Category must be at least 2 characters')
      .max(60, 'Category must not exceed 60 characters')
      .toLowerCase(),
    sku: z
      .string({ required_error: 'SKU is required' })
      .trim()
      .min(2, 'SKU must be at least 2 characters')
      .max(60, 'SKU must not exceed 60 characters')
      .toUpperCase(),
    stock: z.coerce
      .number({ required_error: 'Stock is required', invalid_type_error: 'Stock must be a number' })
      .int('Stock must be an integer')
      .min(0, 'Stock cannot be negative'),
    images: z.array(z.string().url('Each image must be a valid URL')).max(10).default([]),
    isActive: z.boolean().optional().default(true),
  }),
});

export const updateProductSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
  body: z
    .object({
      name: z.string().trim().min(2).max(160).optional(),
      description: z.string().trim().min(5).max(4000).optional(),
      price: z.coerce.number().positive().max(1_000_000).optional(),
      currency: z.string().trim().length(3).toLowerCase().optional(),
      category: z.string().trim().min(2).max(60).toLowerCase().optional(),
      sku: z.string().trim().min(2).max(60).toUpperCase().optional(),
      stock: z.coerce.number().int().min(0).optional(),
      images: z.array(z.string().url()).max(10).optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
});

export const productIdParamSchema = z.object({
  params: z.object({
    id: objectIdSchema,
  }),
});

export const listProductsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(12),
    q: z.string().trim().min(1).max(100).optional(),
    category: z.string().trim().toLowerCase().optional(),
    minPrice: z.coerce.number().min(0).optional(),
    maxPrice: z.coerce.number().min(0).optional(),
    inStock: z.enum(['true', 'false']).optional(),
    sort: z.enum(['newest', 'price_asc', 'price_desc', 'name_asc']).default('newest'),
  }),
});
