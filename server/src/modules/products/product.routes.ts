import { Router } from 'express';
import type { NextFunction, Response } from 'express';
import { requireAuth, type AuthRequest } from '../auth/auth.middleware.js';
import {
  listProducts,
  registerProductView,
  removeProductReaction,
  searchProductByReference,
  updateProductReaction,
} from './product.controller.js';

export const productRouter = Router();
productRouter.use(requireAuth);
productRouter.use((request: AuthRequest, response: Response, next: NextFunction) => {
  if (request.user?.role !== 'AGENT' || request.user.status !== 'ACTIF') {
    response.status(403).json({ error: 'Un compte agent actif est requis pour consulter le catalogue.' });
    return;
  }
  next();
});
productRouter.get('/search', searchProductByReference);
productRouter.get('/', listProducts);
productRouter.post('/:id/view', registerProductView);
productRouter.put('/:id/reaction', updateProductReaction);
productRouter.delete('/:id/reaction', removeProductReaction);
