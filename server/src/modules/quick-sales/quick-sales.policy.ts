import type { ProductSalesProcess, QuickSaleStatus } from '@prisma/client'

export type QuickSaleOffer = {
  salesProcess: ProductSalesProcess
  priceMode: 'FIXED' | 'QUOTE'
  price: bigint | null
  fullCycleCommissionAmount: bigint | null
}

export const MAX_QUICK_SALE_COMMISSION_AMOUNT = 9_223_372_036_854_775_807n

export function isQuickSaleQuantityAllowed(quantity: number, minimum: number): boolean {
  return Number.isSafeInteger(quantity)
    && Number.isSafeInteger(minimum)
    && minimum >= 1
    && minimum <= 99
    && quantity >= minimum
    && quantity <= 99
}

export function calculateQuickSaleCommissionAmount(unitCommissionAmount: bigint, quantity: number): bigint | null {
  if (unitCommissionAmount <= 0n || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 99) return null
  const total = unitCommissionAmount * BigInt(quantity)
  return total <= MAX_QUICK_SALE_COMMISSION_AMOUNT ? total : null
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
    && input.commissionAmount <= MAX_QUICK_SALE_COMMISSION_AMOUNT
    && !input.alreadyCredited
}
