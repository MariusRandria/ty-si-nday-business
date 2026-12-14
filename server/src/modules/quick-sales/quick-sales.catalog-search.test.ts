import assert from 'node:assert/strict'
import test from 'node:test'
import { toQuickSaleProductFullTextQuery } from './quick-sales.catalog-search.js'

test('builds a prefix search from product-name terms', () => {
  assert.equal(toQuickSaleProductFullTextQuery('kit solaire 100W'), '+kit* +solaire* +100W*')
})

test('removes search operators and ignores terms too short for MySQL full-text search', () => {
  assert.equal(toQuickSaleProductFullTextQuery('++écran -AI 4G'), '+écran*')
})
