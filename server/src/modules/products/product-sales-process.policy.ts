import type { ProductSalesProcess } from '@prisma/client'

export function isAvailableForAccompaniedSales(salesProcess: ProductSalesProcess): boolean {
  return salesProcess === 'ACCOMPANIED' || salesProcess === 'BOTH'
}
