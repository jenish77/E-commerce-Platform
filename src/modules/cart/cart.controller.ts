import { Request, Response } from 'express';
import { env } from '../../config/env';
import { asyncHandler } from '../../utils/asyncHandler';
import { sendSuccess } from '../../utils/apiResponse';
import { AppError } from '../../utils/AppError';
import * as cartService from './cart.service';

const setGuestCookie = (res: Response, guestId: string): void => {
  res.cookie('guestId', guestId, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: 14 * 24 * 60 * 60 * 1000,
  });
};

export const getCart = asyncHandler(async (req: Request, res: Response) => {
  const cart = await cartService.getCart({
    userId: req.user?.userId,
    guestId: req.guestId,
  });

  return sendSuccess(res, 200, 'Cart retrieved successfully', cart);
});

export const addItemToCart = asyncHandler(async (req: Request, res: Response) => {
  const result = await cartService.addItemToCart({
    userId: req.user?.userId,
    guestId: req.guestId,
    productId: req.body.productId,
    quantity: req.body.quantity,
  });

  if (result.guestId) {
    setGuestCookie(res, result.guestId);
    res.setHeader('x-guest-id', result.guestId);
  }

  return sendSuccess(res, 200, 'Item added to cart successfully', result.cart);
});

export const updateCartItem = asyncHandler(async (req: Request, res: Response) => {
  const cart = await cartService.updateCartItemQuantity({
    userId: req.user?.userId,
    guestId: req.guestId,
    productId: req.params.productId,
    quantity: req.body.quantity,
  });

  return sendSuccess(res, 200, 'Cart item updated successfully', cart);
});

export const removeCartItem = asyncHandler(async (req: Request, res: Response) => {
  const removeAll = req.query.all === 'true';
  const decrementBy =
    typeof req.query.quantity === 'number' ? req.query.quantity : undefined;

  const cart = await cartService.removeCartItem({
    userId: req.user?.userId,
    guestId: req.guestId,
    productId: req.params.productId,
    all: removeAll,
    decrementBy,
  });

  const stillInCart = cart.items.some((item) => item.productId === req.params.productId);
  const message = stillInCart
    ? 'Item quantity decreased successfully'
    : 'Item removed from cart successfully';

  return sendSuccess(res, 200, message, cart);
});

export const clearCart = asyncHandler(async (req: Request, res: Response) => {
  const cart = await cartService.clearCart({
    userId: req.user?.userId,
    guestId: req.guestId,
  });

  return sendSuccess(res, 200, 'Cart cleared successfully', cart);
});

export const mergeCart = asyncHandler(async (req: Request, res: Response) => {
  const guestId = req.body.guestId ?? req.guestId;
  if (!guestId) {
    throw new AppError(400, 'No guestId provided to merge.', 'GUEST_ID_REQUIRED');
  }

  const merged = await cartService.mergeGuestCartToUser(guestId, req.user!.userId);
  res.clearCookie('guestId');

  const cart =
    merged ??
    (await cartService.getCart({
      userId: req.user!.userId,
    }));

  return sendSuccess(res, 200, 'Guest cart merged successfully', cart);
});
