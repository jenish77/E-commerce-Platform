import { Router } from 'express';
import { authenticate, optionalAuth } from '../../middlewares/auth.middleware';
import { validate } from '../../middlewares/validate.middleware';
import * as cartController from './cart.controller';
import {
  addToCartSchema,
  mergeCartSchema,
  removeCartItemSchema,
  updateCartItemSchema,
} from './cart.validation';

const router = Router();

// Guest & logged-in customer cart operations
router.get('/', optionalAuth, cartController.getCart);
router.post('/items', optionalAuth, validate(addToCartSchema), cartController.addItemToCart);
router.patch(
  '/items/:productId',
  optionalAuth,
  validate(updateCartItemSchema),
  cartController.updateCartItem
);
router.delete(
  '/items/:productId',
  optionalAuth,
  validate(removeCartItemSchema),
  cartController.removeCartItem
);
router.delete('/', optionalAuth, cartController.clearCart);

// Explicit merge endpoint (requires login)
router.post('/merge', authenticate, validate(mergeCartSchema), cartController.mergeCart);

export const cartRoutes = router;
