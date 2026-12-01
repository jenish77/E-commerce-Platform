import { Types } from 'mongoose';
import Stripe from 'stripe';
import { env } from '../../config/env';
import { stripe } from '../../config/stripe';
import type { UserRole } from '../../types/express';
import { AppError } from '../../utils/AppError';
import { Cart } from '../cart/cart.model';
import { mergeGuestCartToUser } from '../cart/cart.service';
import { Product } from '../product/product.model';
import { IOrder, IOrderItem, Order } from './order.model';

interface PreparedCheckout {
  orderItems: IOrderItem[];
  currency: string;
  subtotal: number;
  totalAmount: number;
  totalAmountCents: number;
}

const prepareUserCartForCheckout = async (
  userId: string,
  guestId?: string
): Promise<PreparedCheckout> => {
  if (guestId) {
    await mergeGuestCartToUser(guestId, userId);
  }

  const cart = await Cart.findOne({ userId: new Types.ObjectId(userId) }).lean();
  if (!cart || cart.items.length === 0) {
    throw new AppError(400, 'Your cart is empty. Add products before checkout.', 'EMPTY_CART');
  }

  const productIds = cart.items.map((item) => item.productId);
  const products = await Product.find({ _id: { $in: productIds }, isActive: true })
    .select('_id name sku price currency stock')
    .lean();

  const productMap = new Map(products.map((p) => [String(p._id), p]));

  const orderItems: IOrderItem[] = [];
  let subtotal = 0;
  let currency: string | null = null;

  for (const item of cart.items) {
    const product = productMap.get(String(item.productId));
    if (!product) {
      throw new AppError(
        400,
        'One or more products in your cart are no longer available.',
        'PRODUCT_UNAVAILABLE'
      );
    }

    if (product.stock < item.quantity) {
      throw new AppError(
        400,
        `Insufficient stock for "${product.name}". Available: ${product.stock}.`,
        'INSUFFICIENT_STOCK'
      );
    }

    const itemCurrency = (product.currency || 'usd').toLowerCase();
    if (currency && currency !== itemCurrency) {
      throw new AppError(
        400,
        'All items in a single checkout must share the same currency.',
        'MIXED_CURRENCY'
      );
    }
    currency = itemCurrency;

    const unitPrice = Number(product.price.toFixed(2));
    const lineTotal = Number((unitPrice * item.quantity).toFixed(2));
    subtotal += lineTotal;

    orderItems.push({
      productId: product._id,
      name: product.name,
      sku: product.sku,
      unitPrice,
      quantity: item.quantity,
      lineTotal,
    });
  }

  const totalAmount = Number(subtotal.toFixed(2));
  const totalAmountCents = Math.round(totalAmount * 100);

  if (totalAmountCents < 50) {
    throw new AppError(
      400,
      'Minimum payable order amount is 0.50 in the selected currency.',
      'AMOUNT_TOO_SMALL'
    );
  }

  return {
    orderItems,
    currency: currency || 'usd',
    subtotal: totalAmount,
    totalAmount,
    totalAmountCents,
  };
};

export const finalizePaidOrder = async (
  orderId: string,
  stripePaymentIntentId?: string
): Promise<IOrder | null> => {
  const updatedOrder = await Order.findOneAndUpdate(
    { _id: orderId, status: { $ne: 'paid' } },
    {
      $set: {
        status: 'paid',
        paidAt: new Date(),
        ...(stripePaymentIntentId ? { stripePaymentIntentId } : {}),
      },
    },
    { new: true }
  );

  if (!updatedOrder) {
    return Order.findById(orderId);
  }

  // Decrement stock and clear user's cart
  await Promise.all([
    ...updatedOrder.items.map((item) =>
      Product.updateOne(
        { _id: item.productId, stock: { $gte: item.quantity } },
        { $inc: { stock: -item.quantity } }
      )
    ),
    Cart.updateOne({ userId: updatedOrder.userId }, { $set: { items: [] } }),
  ]);

  return updatedOrder;
};

export const createPaymentIntent = async (params: {
  userId: string;
  userEmail: string;
  guestId?: string;
}) => {
  const prepared = await prepareUserCartForCheckout(params.userId, params.guestId);

  const order = await Order.create({
    userId: new Types.ObjectId(params.userId),
    items: prepared.orderItems,
    currency: prepared.currency,
    subtotal: prepared.subtotal,
    totalAmount: prepared.totalAmount,
    totalAmountCents: prepared.totalAmountCents,
    status: 'pending',
    paymentProvider: 'stripe',
    paymentMethod: 'payment_intent',
  });

  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount: prepared.totalAmountCents,
      currency: prepared.currency,
      automatic_payment_methods: { enabled: true },
      receipt_email: params.userEmail,
      metadata: {
        orderId: String(order._id),
        userId: params.userId,
      },
    });

    order.stripePaymentIntentId = paymentIntent.id;
    await order.save();

    return {
      orderId: String(order._id),
      paymentIntentId: paymentIntent.id,
      clientSecret: paymentIntent.client_secret,
      amount: order.totalAmount,
      amountCents: order.totalAmountCents,
      currency: order.currency,
      status: order.status,
      items: order.items,
    };
  } catch (error) {
    order.status = 'failed';
    await order.save();
    throw error;
  }
};

export const createCheckoutSession = async (params: {
  userId: string;
  userEmail: string;
  guestId?: string;
  successUrl?: string;
  cancelUrl?: string;
}) => {
  const prepared = await prepareUserCartForCheckout(params.userId, params.guestId);

  const order = await Order.create({
    userId: new Types.ObjectId(params.userId),
    items: prepared.orderItems,
    currency: prepared.currency,
    subtotal: prepared.subtotal,
    totalAmount: prepared.totalAmount,
    totalAmountCents: prepared.totalAmountCents,
    status: 'pending',
    paymentProvider: 'stripe',
    paymentMethod: 'checkout_session',
  });

  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer_email: params.userEmail,
      line_items: prepared.orderItems.map((item) => ({
        price_data: {
          currency: prepared.currency,
          product_data: {
            name: item.name,
            metadata: {
              productId: String(item.productId),
              sku: item.sku,
            },
          },
          unit_amount: Math.round(item.unitPrice * 100),
        },
        quantity: item.quantity,
      })),
      success_url: params.successUrl ?? env.STRIPE_SUCCESS_URL,
      cancel_url: params.cancelUrl ?? env.STRIPE_CANCEL_URL,
      metadata: {
        orderId: String(order._id),
        userId: params.userId,
      },
      payment_intent_data: {
        metadata: {
          orderId: String(order._id),
          userId: params.userId,
        },
      },
    });

    order.stripeCheckoutSessionId = session.id;
    if (typeof session.payment_intent === 'string') {
      order.stripePaymentIntentId = session.payment_intent;
    }
    await order.save();

    return {
      orderId: String(order._id),
      sessionId: session.id,
      checkoutUrl: session.url,
      amount: order.totalAmount,
      amountCents: order.totalAmountCents,
      currency: order.currency,
      status: order.status,
      items: order.items,
    };
  } catch (error) {
    order.status = 'failed';
    await order.save();
    throw error;
  }
};

export const confirmOrderPayment = async (
  orderId: string,
  userId: string,
  role: UserRole
) => {
  const order = await Order.findById(orderId);
  if (!order) {
    throw new AppError(404, 'Order not found.', 'ORDER_NOT_FOUND');
  }

  if (role !== 'admin' && String(order.userId) !== userId) {
    throw new AppError(403, 'You do not have access to this order.', 'FORBIDDEN');
  }

  if (order.status === 'paid') {
    return order.toObject();
  }

  if (order.stripePaymentIntentId) {
    const intent = await stripe.paymentIntents.retrieve(order.stripePaymentIntentId);
    if (intent.status === 'succeeded') {
      const updated = await finalizePaidOrder(String(order._id), intent.id);
      return updated?.toObject() ?? order.toObject();
    }
    if (intent.status === 'canceled') {
      order.status = 'cancelled';
      await order.save();
    }
    return order.toObject();
  }

  if (order.stripeCheckoutSessionId) {
    const session = await stripe.checkout.sessions.retrieve(order.stripeCheckoutSessionId);
    if (session.payment_status === 'paid') {
      const intentId =
        typeof session.payment_intent === 'string' ? session.payment_intent : undefined;
      const updated = await finalizePaidOrder(String(order._id), intentId);
      return updated?.toObject() ?? order.toObject();
    }
    if (session.status === 'expired') {
      order.status = 'cancelled';
      await order.save();
    }
    return order.toObject();
  }

  return order.toObject();
};

export const handleStripeWebhook = async (rawBody: Buffer, signature: string): Promise<string> => {
  if (!signature) {
    throw new AppError(400, 'Missing stripe-signature header.', 'MISSING_STRIPE_SIGNATURE');
  }

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid webhook signature';
    throw new AppError(400, `Webhook signature verification failed: ${msg}`, 'INVALID_WEBHOOK');
  }

  switch (event.type) {
    case 'payment_intent.succeeded': {
      const intent = event.data.object as Stripe.PaymentIntent;
      const orderId = intent.metadata?.orderId;
      if (orderId) {
        await finalizePaidOrder(orderId, intent.id);
      }
      break;
    }

    case 'checkout.session.completed': {
      const session = event.data.object as Stripe.Checkout.Session;
      const orderId = session.metadata?.orderId;
      if (orderId && session.payment_status === 'paid') {
        const paymentIntentId =
          typeof session.payment_intent === 'string' ? session.payment_intent : undefined;
        await finalizePaidOrder(orderId, paymentIntentId);
      }
      break;
    }

    case 'payment_intent.payment_failed': {
      const intent = event.data.object as Stripe.PaymentIntent;
      const orderId = intent.metadata?.orderId;
      if (orderId) {
        await Order.findOneAndUpdate(
          { _id: orderId, status: 'pending' },
          { $set: { status: 'failed' } }
        );
      }
      break;
    }

    default:
      break;
  }

  return event.type;
};

export const listOrders = async (params: {
  userId: string;
  role: UserRole;
  page: number;
  limit: number;
}) => {
  const filter = params.role === 'admin' ? {} : { userId: new Types.ObjectId(params.userId) };
  const skip = (params.page - 1) * params.limit;

  const [items, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(params.limit).lean(),
    Order.countDocuments(filter),
  ]);

  return {
    items,
    pagination: {
      page: params.page,
      limit: params.limit,
      total,
      totalPages: Math.ceil(total / params.limit) || 1,
    },
  };
};

export const getOrderById = async (orderId: string, userId: string, role: UserRole) => {
  const order = await Order.findById(orderId).lean();
  if (!order) {
    throw new AppError(404, 'Order not found.', 'ORDER_NOT_FOUND');
  }

  if (role !== 'admin' && String(order.userId) !== userId) {
    throw new AppError(403, 'You do not have access to this order.', 'FORBIDDEN');
  }

  return order;
};
