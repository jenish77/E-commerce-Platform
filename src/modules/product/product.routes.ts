import { Router } from 'express';
import { authenticate } from '../../middlewares/auth.middleware';
import { authorize } from '../../middlewares/rbac.middleware';
import { validate } from '../../middlewares/validate.middleware';
import * as productController from './product.controller';
import {
  createProductSchema,
  listProductsSchema,
  productIdParamSchema,
  updateProductSchema,
} from './product.validation';

const router = Router();

// Public catalog endpoints
router.get('/', validate(listProductsSchema), productController.listProducts);
router.get('/:id', validate(productIdParamSchema), productController.getProductById);

// Admin-only product management endpoints
router.post(
  '/',
  authenticate,
  authorize('admin'),
  validate(createProductSchema),
  productController.createProduct
);
router.patch(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(updateProductSchema),
  productController.updateProduct
);
router.put(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(updateProductSchema),
  productController.updateProduct
);
router.delete(
  '/:id',
  authenticate,
  authorize('admin'),
  validate(productIdParamSchema),
  productController.deleteProduct
);

export const productRoutes = router;
