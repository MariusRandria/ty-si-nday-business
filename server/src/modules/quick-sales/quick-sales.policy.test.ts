import assert from 'node:assert/strict'
import test from 'node:test'
import { calculateQuickSaleCommissionAmount, canCreditQuickSaleCommission, canTransitionQuickSaleStatus, isQuickSaleOffer, isQuickSaleQuantityAllowed, MAX_QUICK_SALE_COMMISSION_AMOUNT } from './quick-sales.policy.js'

const eligibleOffer = {
  salesProcess: 'QUICK' as const,
  priceMode: 'FIXED' as const,
  price: 250_000n,
  fullCycleCommissionAmount: 25_000n,
}

test('only fixed-price offers configured for the quick process can be ordered', () => {
  assert.equal(isQuickSaleOffer(eligibleOffer), true)
  assert.equal(isQuickSaleOffer({ ...eligibleOffer, salesProcess: 'ACCOMPANIED' }), false)
  assert.equal(isQuickSaleOffer({ ...eligibleOffer, priceMode: 'QUOTE', price: null }), false)
  assert.equal(isQuickSaleOffer({ ...eligibleOffer, fullCycleCommissionAmount: null }), false)
})

test('quick-sale processing follows forward-only status transitions', () => {
  assert.equal(canTransitionQuickSaleStatus('NEW', 'CONTACTED'), true)
  assert.equal(canTransitionQuickSaleStatus('CONTACTED', 'IN_PROGRESS'), true)
  assert.equal(canTransitionQuickSaleStatus('IN_PROGRESS', 'COMPLETED'), true)
  assert.equal(canTransitionQuickSaleStatus('COMPLETED', 'CANCELLED'), false)
  assert.equal(canTransitionQuickSaleStatus('CANCELLED', 'IN_PROGRESS'), false)
  assert.equal(canTransitionQuickSaleStatus('NEW', 'COMPLETED'), false)
})

test('quick-sale commission is multiplied by quantity and kept within the transaction limit', () => {
  assert.equal(calculateQuickSaleCommissionAmount(10_000n, 50), 500_000n)
  assert.equal(calculateQuickSaleCommissionAmount(MAX_QUICK_SALE_COMMISSION_AMOUNT, 2), null)
  assert.equal(calculateQuickSaleCommissionAmount(10_000n, 0), null)
})

test('quick-sale quantity must meet the configured product minimum', () => {
  assert.equal(isQuickSaleQuantityAllowed(1, 1), true)
  assert.equal(isQuickSaleQuantityAllowed(1, 2), false)
  assert.equal(isQuickSaleQuantityAllowed(50, 50), true)
  assert.equal(isQuickSaleQuantityAllowed(100, 2), false)
  assert.equal(isQuickSaleQuantityAllowed(1, 100), false)
})

test('commission can be credited only once after processing and payment verification', () => {
  const ready = {
    status: 'IN_PROGRESS' as const,
    paymentReference: 'PAY-1234',
    paymentMethod: 'MVOLA',
    commissionAmount: 25_000n,
    alreadyCredited: false,
  }
  assert.equal(canCreditQuickSaleCommission(ready), true)
  assert.equal(canCreditQuickSaleCommission({ ...ready, alreadyCredited: true }), false)
  assert.equal(canCreditQuickSaleCommission({ ...ready, paymentReference: '' }), false)
  assert.equal(canCreditQuickSaleCommission({ ...ready, paymentMethod: null }), false)
  assert.equal(canCreditQuickSaleCommission({ ...ready, status: 'CONTACTED' }), false)
  assert.equal(canCreditQuickSaleCommission({ ...ready, commissionAmount: MAX_QUICK_SALE_COMMISSION_AMOUNT + 1n }), false)
})
