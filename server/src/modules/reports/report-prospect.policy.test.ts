import assert from 'node:assert/strict'
import test from 'node:test'
import { findClaimForProduct, reportProductKey } from './report-prospect.policy.js'

test('a report for the same prospect and product is blocked regardless of which supplier claimed it', () => {
  const productKey = reportProductKey(12)
  const claim = { productKey, supplierId: 9 }
  assert.equal(findClaimForProduct([claim], productKey), claim)
})

test('the same prospect can be reported for a different product', () => {
  const existingClaim = { productKey: reportProductKey(12), supplierId: 7 }
  assert.equal(findClaimForProduct([existingClaim], reportProductKey(21)), null)
})

test('custom service product keys are stable across letter case and surrounding whitespace', () => {
  assert.equal(reportProductKey(null, ' Service Client '), reportProductKey(null, 'service client'))
})
