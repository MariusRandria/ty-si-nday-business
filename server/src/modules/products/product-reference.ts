const PRODUCT_REFERENCE_PREFIX = 'PRD-'

export function formatProductReference(id: number): string {
  if (!Number.isSafeInteger(id) || id < 1) throw new RangeError('Product ID must be a positive safe integer.')
  return `${PRODUCT_REFERENCE_PREFIX}${String(id).padStart(6, '0')}`
}

export function parseProductReference(value: string): number | null {
  const match = /^PRD-(\d{6,10})$/i.exec(value.trim())
  if (!match) return null
  const id = Number(match[1])
  return Number.isSafeInteger(id) && id > 0 ? id : null
}
