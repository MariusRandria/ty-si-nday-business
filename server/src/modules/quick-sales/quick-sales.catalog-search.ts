export function toQuickSaleProductFullTextQuery(search: string): string {
  return search
    .normalize('NFKC')
    .split(/[^\p{L}\p{N}]+/u)
    .map((term) => term.trim())
    .filter((term) => Array.from(term).length >= 3)
    .map((term) => `+${term}*`)
    .join(' ')
}
