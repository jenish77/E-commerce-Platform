import { Router } from 'express';
import { authenticate, requirePaymentAuth } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import * as paymentController from './payment.controller';
import {
  createPaymentSchema,
  listOrdersSchema,
  orderIdParamSchema,
} from './payment.validation';

const paymentRouter = Router();

// Strictly enforce login from backend before any payment initiation or confirmation
paymentRouter.post(
  '/create-payment-intent',
  requirePaymentAuth,
  validate(createPaymentSchema),
  paymentController.createPaymentIntent
);
paymentRouter.post(
  '/checkout-session',
  requirePaymentAuth,
  validate(createPaymentSchema),
  paymentController.createCheckoutSession
);
paymentRouter.post(
  '/confirm/:orderId',
  requirePaymentAuth,
  validate(orderIdParamSchema),
  paymentController.confirmOrderPayment
);

const orderRouter = Router();

orderRouter.get('/', authenticate, validate(listOrdersSchema), paymentController.listOrders);
orderRouter.get('/:orderId', authenticate, validate(orderIdParamSchema), paymentController.getOrderById);

export const paymentRoutes = paymentRouter;
export const orderRoutes = orderRouter;
