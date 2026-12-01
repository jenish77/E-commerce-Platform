import crypto from 'crypto';
import { Types } from 'mongoose';
import { AppError } from '../../utils/AppError';
import { Product } from '../product/product.model';
import { Cart, ICart } from './cart.model';

const GUEST_CART_TTL_MS = 14 * 24 * 60 * 60 * 1000;

export interface FormattedCartItem {
  productId: string;
  name: string;
  slug: string;
  sku: string;
  unitPrice: number;
  currency: string;
  quantity: number;
  lineTotal: number;
  availableStock: number;
  image?: string;
}

export interface FormattedCart {
  id: string | null;
  ownerType: 'user' | 'guest';
  guestId?: string;
  items: FormattedCartItem[];
  totalItems: number;
  subtotal: number;
  currency: string;
}

const formatCart = async (cart: ICart | null, ownerType: 'user' | 'guest', guestId?: string): Promise<FormattedCart> => {
  if (!cart || cart.items.length === 0) {
    return {
      id: cart ? String(cart._id) : null,
      ownerType,
      ...(guestId ? { guestId } : {}),
      items: [],
      totalItems: 0,
      subtotal: 0,
      currency: 'usd',
    };
  }

  const productIds = cart.items.map((item) => item.productId);
  const products = await Product.find({ _id: { $in: productIds }, isActive: true })
    .select('_id name slug sku price currency stock images')
    .lean();

  const productMap = new Map(products.map((p) => [String(p._id), p]));

  const formattedItems: FormattedCartItem[] = [];
  let subtotal = 0;
  let totalItems = 0;
  let currency = 'usd';

  for (const item of cart.items) {
    const product = productMap.get(String(item.productId));
    if (!product) continue;

    currency = product.currency || 'usd';
    const lineTotal = Number((product.price * item.quantity).toFixed(2));
    subtotal += lineTotal;
    totalItems += item.quantity;

    formattedItems.push({
      productId: String(product._id),
      name: product.name,
      slug: product.slug,
      sku: product.sku,
      unitPrice: product.price,
      currency,
      quantity: item.quantity,
      lineTotal,
      availableStock: product.stock,
      image: product.images[0],
    });
  }

  return {
    id: String(cart._id),
    ownerType,
    ...(guestId ? { guestId } : {}),
    items: formattedItems,
    totalItems,
    subtotal: Number(subtotal.toFixed(2)),
    currency,
  };
};

export const getCart = async (params: {
  userId?: string;
  guestId?: string;
}): Promise<FormattedCart> => {
  if (params.userId) {
    const cart = await Cart.findOne({ userId: new Types.ObjectId(params.userId) });
    return formatCart(cart, 'user');
  }

  if (params.guestId) {
    const cart = await Cart.findOne({ guestId: params.guestId });
    return formatCart(cart, 'guest', params.guestId);
  }

  return {
    id: null,
    ownerType: 'guest',
    items: [],
    totalItems: 0,
    subtotal: 0,
    currency: 'usd',
  };
};

export const addItemToCart = async (params: {
  userId?: string;
  guestId?: string;
  productId: string;
  quantity: number;
}): Promise<{ cart: FormattedCart; guestId?: string; isNewGuest: boolean }> => {
  const product = await Product.findOne({
    _id: new Types.ObjectId(params.productId),
    isActive: true,
  })
    .select('_id stock price')
    .lean();

  if (!product) {
    throw new AppError(404, 'Product not found or unavailable.', 'PRODUCT_NOT_FOUND');
  }

  if (product.stock < 1) {
    throw new AppError(400, 'Product is out of stock.', 'OUT_OF_STOCK');
  }

  let cart: ICart | null = null;
  let effectiveGuestId = params.guestId;
  let isNewGuest = false;

  if (params.userId) {
    const userObjectId = new Types.ObjectId(params.userId);
    cart = await Cart.findOne({ userId: userObjectId });
    if (!cart) {
      cart = new Cart({ userId: userObjectId, items: [] });
    }
  } else {
    if (!effectiveGuestId) {
      effectiveGuestId = crypto.randomUUID();
      isNewGuest = true;
    }
    cart = await Cart.findOne({ guestId: effectiveGuestId });
    if (!cart) {
      cart = new Cart({
        guestId: effectiveGuestId,
        items: [],
        expiresAt: new Date(Date.now() + GUEST_CART_TTL_MS),
      });
    } else {
      cart.expiresAt = new Date(Date.now() + GUEST_CART_TTL_MS);
    }
  }

  const existingItem = cart.items.find(
    (item) => String(item.productId) === params.productId
  );
  const nextQuantity = (existingItem?.quantity ?? 0) + params.quantity;

  if (nextQuantity > product.stock) {
    throw new AppError(
      400,
      `Insufficient stock. Only ${product.stock} unit(s) available.`,
      'INSUFFICIENT_STOCK'
    );
  }

  if (existingItem) {
    existingItem.quantity = nextQuantity;
  } else {
    cart.items.push({
      productId: new Types.ObjectId(params.productId),
      quantity: nextQuantity,
    });
  }

  await cart.save();

  const formatted = await formatCart(
    cart,
    params.userId ? 'user' : 'guest',
    params.userId ? undefined : effectiveGuestId
  );

  return {
    cart: formatted,
    guestId: params.userId ? undefined : effectiveGuestId,
    isNewGuest,
  };
};

const findCartWithItem = async (params: {
  userId?: string;
  guestId?: string;
  productId: string;
}): Promise<{ cart: ICart; itemIndex: number }> => {
  const filter = params.userId
    ? { userId: new Types.ObjectId(params.userId) }
    : params.guestId
      ? { guestId: params.guestId }
      : null;

  if (!filter) {
    throw new AppError(404, 'Cart not found.', 'CART_NOT_FOUND');
  }

  const cart = await Cart.findOne(filter);
  if (!cart) {
    throw new AppError(404, 'Cart not found.', 'CART_NOT_FOUND');
  }

  const itemIndex = cart.items.findIndex(
    (item) => String(item.productId) === params.productId
  );

  if (itemIndex === -1) {
    throw new AppError(404, 'Product not found in cart.', 'CART_ITEM_NOT_FOUND');
  }

  return { cart, itemIndex };
};

export const updateCartItemQuantity = async (params: {
  userId?: string;
  guestId?: string;
  productId: string;
  quantity: number;
}): Promise<FormattedCart> => {
  const { cart, itemIndex } = await findCartWithItem(params);

  if (params.quantity === 0) {
    cart.items.splice(itemIndex, 1);
  } else {
    const product = await Product.findOne({
      _id: new Types.ObjectId(params.productId),
      isActive: true,
    })
      .select('_id stock')
      .lean();

    if (!product) {
      throw new AppError(404, 'Product not found or unavailable.', 'PRODUCT_NOT_FOUND');
    }

    if (params.quantity > product.stock) {
      throw new AppError(
        400,
        `Insufficient stock. Only ${product.stock} unit(s) available.`,
        'INSUFFICIENT_STOCK'
      );
    }

    cart.items[itemIndex].quantity = params.quantity;
  }

  if (!params.userId) {
    cart.expiresAt = new Date(Date.now() + GUEST_CART_TTL_MS);
  }

  await cart.save();
  return formatCart(cart, params.userId ? 'user' : 'guest', params.userId ? undefined : params.guestId);
};

export const removeCartItem = async (params: {
  userId?: string;
  guestId?: string;
  productId: string;
  all?: boolean;
  decrementBy?: number;
}): Promise<FormattedCart> => {
  const { cart, itemIndex } = await findCartWithItem(params);

  if (params.all) {
    cart.items.splice(itemIndex, 1);
  } else {
    const step = params.decrementBy ?? 1;
    const nextQuantity = cart.items[itemIndex].quantity - step;
    if (nextQuantity <= 0) {
      cart.items.splice(itemIndex, 1);
    } else {
      cart.items[itemIndex].quantity = nextQuantity;
    }
  }

  if (!params.userId) {
    cart.expiresAt = new Date(Date.now() + GUEST_CART_TTL_MS);
  }

  await cart.save();
  return formatCart(
    cart,
    params.userId ? 'user' : 'guest',
    params.userId ? undefined : params.guestId
  );
};

export const clearCart = async (params: {
  userId?: string;
  guestId?: string;
}): Promise<FormattedCart> => {
  const filter = params.userId
    ? { userId: new Types.ObjectId(params.userId) }
    : params.guestId
      ? { guestId: params.guestId }
      : null;

  if (filter) {
    await Cart.findOneAndUpdate(filter, { $set: { items: [] } });
  }

  return {
    id: null,
    ownerType: params.userId ? 'user' : 'guest',
    ...(params.userId ? {} : params.guestId ? { guestId: params.guestId } : {}),
    items: [],
    totalItems: 0,
    subtotal: 0,
    currency: 'usd',
  };
};

export const mergeGuestCartToUser = async (
  guestId: string | undefined,
  userId: string
): Promise<FormattedCart | null> => {
  if (!guestId) return null;

  const guestCart = await Cart.findOne({ guestId });
  if (!guestCart || guestCart.items.length === 0) {
    if (guestCart) {
      await Cart.deleteOne({ _id: guestCart._id });
    }
    return null;
  }

  const userObjectId = new Types.ObjectId(userId);
  let userCart = await Cart.findOne({ userId: userObjectId });

  if (!userCart) {
    userCart = new Cart({ userId: userObjectId, items: [] });
  }

  const productIds = guestCart.items.map((item) => item.productId);
  const products = await Product.find({ _id: { $in: productIds }, isActive: true })
    .select('_id stock')
    .lean();
  const stockMap = new Map(products.map((p) => [String(p._id), p.stock]));

  for (const guestItem of guestCart.items) {
    const productIdStr = String(guestItem.productId);
    const availableStock = stockMap.get(productIdStr);
    if (!availableStock || availableStock < 1) continue;

    const existing = userCart.items.find((i) => String(i.productId) === productIdStr);
    if (existing) {
      existing.quantity = Math.min(existing.quantity + guestItem.quantity, availableStock);
    } else {
      userCart.items.push({
        productId: guestItem.productId,
        quantity: Math.min(guestItem.quantity, availableStock),
      });
    }
  }

  await userCart.save();
  await Cart.deleteOne({ _id: guestCart._id });

  return formatCart(userCart, 'user');
};
