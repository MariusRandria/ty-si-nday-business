import assert from 'node:assert/strict'
import test from 'node:test'
import { isAvailableForAccompaniedSales } from './product-sales-process.policy.js'

test('accompanied reports accept accompanied and shared offers, but not quick-only offers', () => {
  assert.equal(isAvailableForAccompaniedSales('ACCOMPANIED'), true)
  assert.equal(isAvailableForAccompaniedSales('BOTH'), true)
  assert.equal(isAvailableForAccompaniedSales('QUICK'), false)
})
