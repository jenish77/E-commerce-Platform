import crypto from 'crypto';
import { FilterQuery, SortOrder } from 'mongoose';
import { AppError } from '../../utils/AppError';
import { IProduct, Product } from './product.model';

const slugify = (text: string): string => {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
};

const buildUniqueSlug = async (name: string): Promise<string> => {
  const base = slugify(name) || 'product';
  const existing = await Product.exists({ slug: base });
  if (!existing) return base;
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
};

export interface CreateProductInput {
  name: string;
  description: string;
  price: number;
  currency: string;
  category: string;
  sku: string;
  stock: number;
  images: string[];
  isActive: boolean;
}

export interface ListProductsQuery {
  page: number;
  limit: number;
  q?: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: 'true' | 'false';
  sort: 'newest' | 'price_asc' | 'price_desc' | 'name_asc';
}

export const createProduct = async (input: CreateProductInput) => {
  const slug = await buildUniqueSlug(input.name);
  const product = await Product.create({
    ...input,
    price: Number(input.price.toFixed(2)),
    slug,
  });
  return product.toObject();
};

export const listProducts = async (query: ListProductsQuery) => {
  const filter: FilterQuery<IProduct> = { isActive: true };

  if (query.category) {
    filter.category = query.category;
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    filter.price = {};
    if (query.minPrice !== undefined) filter.price.$gte = query.minPrice;
    if (query.maxPrice !== undefined) filter.price.$lte = query.maxPrice;
  }

  if (query.inStock === 'true') {
    filter.stock = { $gt: 0 };
  } else if (query.inStock === 'false') {
    filter.stock = 0;
  }

  if (query.q) {
    filter.$text = { $search: query.q };
  }

  const sortMap: Record<ListProductsQuery['sort'], Record<string, SortOrder>> = {
    newest: { createdAt: -1 },
    price_asc: { price: 1 },
    price_desc: { price: -1 },
    name_asc: { name: 1 },
  };

  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    Product.find(filter)
      .select('_id name slug description price currency category sku stock images isActive createdAt')
      .sort(sortMap[query.sort])
      .skip(skip)
      .limit(query.limit)
      .lean(),
    Product.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit) || 1,
    },
  };
};

export const getProductById = async (productId: string) => {
  const product = await Product.findOne({ _id: productId, isActive: true }).lean();
  if (!product) {
    throw new AppError(404, 'Product not found.', 'PRODUCT_NOT_FOUND');
  }
  return product;
};

export const updateProduct = async (
  productId: string,
  updates: Partial<CreateProductInput>
) => {
  const payload: Record<string, unknown> = { ...updates };
  if (updates.price !== undefined) {
    payload.price = Number(updates.price.toFixed(2));
  }

  const updated = await Product.findByIdAndUpdate(
    productId,
    { $set: payload },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, 'Product not found.', 'PRODUCT_NOT_FOUND');
  }
  return updated;
};

export const deleteProduct = async (productId: string): Promise<void> => {
  const deleted = await Product.findByIdAndDelete(productId).lean();
  if (!deleted) {
    throw new AppError(404, 'Product not found.', 'PRODUCT_NOT_FOUND');
  }
};
