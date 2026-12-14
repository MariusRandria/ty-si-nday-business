import assert from 'node:assert/strict'
import test from 'node:test'
import { commissionAmountForReportType, safeCommissionNumber } from './product-commission.js'

const amounts = {
  leadCommissionAmount: 50_000n,
  saleCommissionAmount: 100_000n,
  fullCycleCommissionAmount: 140_000n,
}

test('selects the commission configured for each report type', () => {
  assert.equal(commissionAmountForReportType('LEAD', amounts), 50_000n)
  assert.equal(commissionAmountForReportType('PROVIDED_CONTACT', amounts), 100_000n)
  assert.equal(commissionAmountForReportType('FULL_CYCLE', amounts), 140_000n)
})

test('supports products without a commission amount and rejects unsafe values', () => {
  assert.equal(commissionAmountForReportType('LEAD', { ...amounts, leadCommissionAmount: null }), null)
  assert.equal(safeCommissionNumber(140_000n), 140_000)
  assert.throws(() => safeCommissionNumber(BigInt(Number.MAX_SAFE_INTEGER) + 1n))
})
