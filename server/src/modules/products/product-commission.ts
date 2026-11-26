import type { ReportType } from '@prisma/client'

export type ProductCommissionAmounts = {
  leadCommissionAmount: bigint | null
  saleCommissionAmount: bigint | null
  fullCycleCommissionAmount: bigint | null
}

export function commissionAmountForReportType(
  reportType: ReportType,
  amounts: ProductCommissionAmounts,
): bigint | null {
  switch (reportType) {
    case 'LEAD':
      return amounts.leadCommissionAmount
    case 'PROVIDED_CONTACT':
      return amounts.saleCommissionAmount
    case 'FULL_CYCLE':
      return amounts.fullCycleCommissionAmount
  }
}

export function safeCommissionNumber(amount: bigint): number {
  const numericAmount = Number(amount)
  if (!Number.isSafeInteger(numericAmount) || numericAmount < 0) {
    throw new Error('Configured product commission must be a non-negative safe integer.')
  }
  return numericAmount
}
