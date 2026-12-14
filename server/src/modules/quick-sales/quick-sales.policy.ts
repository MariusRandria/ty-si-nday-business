import type { ProductSalesProcess, QuickSaleStatus } from '@prisma/client'

export type QuickSaleOffer = {
  salesProcess: ProductSalesProcess
  priceMode: 'FIXED' | 'QUOTE'
  price: bigint | null
  fullCycleCommissionAmount: bigint | null
}

export function isQuickSaleOffer(offer: QuickSaleOffer): boolean {
  return (offer.salesProcess === 'QUICK' || offer.salesProcess === 'BOTH')
    && offer.priceMode === 'FIXED'
    && offer.price !== null
    && offer.price > 0n
    && offer.fullCycleCommissionAmount !== null
    && offer.fullCycleCommissionAmount > 0n
}

const allowedTransitions: Record<QuickSaleStatus, readonly QuickSaleStatus[]> = {
  NEW: ['CONTACTED', 'CANCELLED'],
  CONTACTED: ['IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
}

export function canTransitionQuickSaleStatus(from: QuickSaleStatus, to: QuickSaleStatus): boolean {
  return allowedTransitions[from].includes(to)
}

export function canCreditQuickSaleCommission(input: {
  status: QuickSaleStatus
  paymentReference: string
  paymentMethod: string | null
  commissionAmount: bigint
  alreadyCredited: boolean
}): boolean {
  return input.status === 'IN_PROGRESS'
    && input.paymentReference.trim().length >= 3
    && input.paymentMethod !== null
    && input.commissionAmount > 0n
    && !input.alreadyCredited
}
