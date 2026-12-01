import { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/apiResponse';
import * as paymentService from './payment.service';

export const createPaymentIntent = asyncHandler(async (req: Request, res: Response) => {
  const guestId = req.body.guestId ?? req.guestId ?? req.cookies?.guestId;
  const result = await paymentService.createPaymentIntent({
    userId: req.user!.userId,
    userEmail: req.user!.email,
    guestId: typeof guestId === 'string' ? guestId : undefined,
  });

  if (guestId) {
    res.clearCookie('guestId');
  }

  return sendSuccess(res, 201, 'Stripe PaymentIntent created successfully', result);
});

export const createCheckoutSession = asyncHandler(async (req: Request, res: Response) => {
  const guestId = req.body.guestId ?? req.guestId ?? req.cookies?.guestId;
  const result = await paymentService.createCheckoutSession({
    userId: req.user!.userId,
    userEmail: req.user!.email,
    guestId: typeof guestId === 'string' ? guestId : undefined,
    successUrl: req.body.successUrl,
    cancelUrl: req.body.cancelUrl,
  });

  if (guestId) {
    res.clearCookie('guestId');
  }

  return sendSuccess(res, 201, 'Stripe Checkout Session created successfully', result);
});

export const confirmOrderPayment = asyncHandler(async (req: Request, res: Response) => {
  const order = await paymentService.confirmOrderPayment(
    req.params.orderId,
    req.user!.userId,
    req.user!.role
  );
  return sendSuccess(res, 200, 'Order payment status verified', order);
});

export const stripeWebhook = asyncHandler(async (req: Request, res: Response) => {
  const signature = req.headers['stripe-signature'];
  const eventType = await paymentService.handleStripeWebhook(
    req.body as Buffer,
    typeof signature === 'string' ? signature : ''
  );

  return res.status(200).json({ received: true, eventType });
});

export const listOrders = asyncHandler(async (req: Request, res: Response) => {
  const page = Number(req.query.page) || 1;
  const limit = Number(req.query.limit) || 10;

  const result = await paymentService.listOrders({
    userId: req.user!.userId,
    role: req.user!.role,
    page,
    limit,
  });

  return sendSuccess(res, 200, 'Orders retrieved successfully', result.items, {
    pagination: result.pagination,
  });
});

export const getOrderById = asyncHandler(async (req: Request, res: Response) => {
  const order = await paymentService.getOrderById(
    req.params.orderId,
    req.user!.userId,
    req.user!.role
  );
  return sendSuccess(res, 200, 'Order retrieved successfully', order);
});
