import { Router, type NextFunction, type Response } from 'express';
import { getAdminDashboard, listApplications, resendApplicationApprovalEmail, updateApplication, updateAgentStatus, listReports, updateReport, listWithdrawals, updateWithdrawal } from './admin.controller.js';
import { createProduct, listAdminProducts, updateProductStatus } from '../products/product.controller.js';
import { requireAdminTotp } from '../collaboration/admin-totp.js';
import { collaborationRateLimit } from '../collaboration/collaboration.rate-limit.js';
import type { AuthRequest } from '../auth/auth.middleware.js';
import multer from 'multer';
import {
  isSupportedProductMediaMimeType,
  MAX_PRODUCT_MEDIA_FILES,
  MAX_PRODUCT_MEDIA_FILE_SIZE,
} from '../products/product-media.js';

export const adminRouter = Router();
const parseProductMedia = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PRODUCT_MEDIA_FILE_SIZE, files: MAX_PRODUCT_MEDIA_FILES, fields: 20, fieldSize: 1024 * 1024 },
  fileFilter: (_request, file, callback) => {
    if (!isSupportedProductMediaMimeType(file.mimetype)) {
      callback(new Error('Formats acceptés : JPEG, PNG, WebP, GIF, MP4, WebM ou PDF.'));
      return;
    }
    callback(null, true);
  },
}).array('media', MAX_PRODUCT_MEDIA_FILES);

function handleProductMediaUpload(request: AuthRequest, response: Response, next: NextFunction) {
  parseProductMedia(request, response, (error: unknown) => {
    if (!error) { next(); return; }
    if (error instanceof multer.MulterError && (error.code === 'LIMIT_FILE_SIZE' || error.code === 'LIMIT_FILE_COUNT')) {
      response.status(413).json({
        error: error.code === 'LIMIT_FILE_SIZE'
          ? 'Chaque fichier média ne doit pas dépasser 20 Mo.'
          : `Ajoutez au maximum ${MAX_PRODUCT_MEDIA_FILES} fichiers par offre.`,
      });
      return;
    }
    response.status(400).json({ error: error instanceof Error ? error.message : 'Impossible de lire les fichiers média envoyés.' });
  });
}

const withdrawalPaymentTotpRateLimit = collaborationRateLimit({
  scope: 'admin-withdrawal-payment-totp',
  limit: 10,
  windowMs: 60_000,
  key: (request) => {
    const adminId = (request as AuthRequest).user?.id;
    return `${adminId ?? 'unknown'}:${request.ip ?? 'unknown'}`;
  },
});

function requireWithdrawalPaymentTotp(request: AuthRequest, response: Response, next: NextFunction) {
  if (request.body?.status !== 'PAYE') {
    next();
    return;
  }
  withdrawalPaymentTotpRateLimit(request, response, () => {
    void requireAdminTotp(request, response, next).catch(next);
  });
}

adminRouter.get('/dashboard', getAdminDashboard);
adminRouter.get('/applications', listApplications);
adminRouter.patch('/applications/:id', updateApplication);
adminRouter.post('/applications/:id/resend-approval-email', resendApplicationApprovalEmail);
adminRouter.patch('/agents/:id/status', collaborationRateLimit({ scope: 'admin-agent-status', limit: 10, windowMs: 60_000 }), requireAdminTotp, updateAgentStatus);
adminRouter.get('/reports', listReports);
adminRouter.patch('/reports/:id', updateReport);
adminRouter.get('/withdrawals', listWithdrawals);
adminRouter.patch('/withdrawals/:id', requireWithdrawalPaymentTotp, updateWithdrawal);
adminRouter.get('/products', listAdminProducts);
adminRouter.post('/products', handleProductMediaUpload, createProduct);
adminRouter.patch('/products/:id/status', updateProductStatus);
