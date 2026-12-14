import { createHash } from 'node:crypto'

export function reportProductKey(productId: number | null, customServiceDescription?: string): string {
  if (productId !== null) return `PRODUCT:${productId}`
  const normalizedDescription = customServiceDescription?.trim().toLowerCase() ?? ''
  const descriptionHash = createHash('sha256').update(normalizedDescription, 'utf8').digest('hex')
  return `CUSTOM:${descriptionHash}`
}

export function findClaimForProduct<T extends { productKey: string }>(
  claims: readonly T[],
  productKey: string,
): T | null {
  return claims.find((claim) => claim.productKey === productKey) ?? null
}
