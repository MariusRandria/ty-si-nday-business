import { Router } from 'express'
import type { NextFunction, Response } from 'express'
import type { AuthRequest } from '../auth/auth.middleware.js'
import { requireAdminTotp } from '../collaboration/admin-totp.js'
import { createAgentQuickSale, listAgentQuickSales, listQuickSaleProductOptions } from './quick-sales.controller.js'

export const quickSalesRouter = Router()
quickSalesRouter.get('/products', listQuickSaleProductOptions)
quickSalesRouter.get('/', listAgentQuickSales)
quickSalesRouter.post('/', createAgentQuickSale)

export function requireQuickSaleCompletionTotp(request: AuthRequest, response: Response, next: NextFunction) {
  if (request.body?.status !== 'COMPLETED') {
    next()
    return
  }
  void requireAdminTotp(request, response, next).catch(next)
}
