import assert from 'node:assert/strict'
import test from 'node:test'
import { getWithdrawalProofExtension } from './withdrawal-proof.js'

test('accepts PDF and PNG proofs only when their signatures match the declared MIME type', () => {
  const pdf = Buffer.from('%PDF-1.7')
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])

  assert.equal(getWithdrawalProofExtension(pdf, 'application/pdf'), 'pdf')
  assert.equal(getWithdrawalProofExtension(png, 'image/png'), 'png')
  assert.equal(getWithdrawalProofExtension(pdf, 'image/png'), null)
  assert.equal(getWithdrawalProofExtension(png, 'application/pdf'), null)
  assert.equal(getWithdrawalProofExtension(Buffer.from('not a proof'), 'application/pdf'), null)
})
