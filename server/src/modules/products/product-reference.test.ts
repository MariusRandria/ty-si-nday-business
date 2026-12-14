import assert from 'node:assert/strict'
import test from 'node:test'
import { formatProductReference, parseProductReference } from './product-reference.js'

test('formats stable product references and parses them case-insensitively', () => {
  assert.equal(formatProductReference(1), 'PRD-000001')
  assert.equal(formatProductReference(1_000_000), 'PRD-1000000')
  assert.equal(parseProductReference(' prd-000001 '), 1)
  assert.equal(parseProductReference('PRD-1000000'), 1_000_000)
  assert.equal(parseProductReference('PRD-00001'), null)
  assert.equal(parseProductReference('PRD-ABCDEF'), null)
})
