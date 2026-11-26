import assert from 'node:assert/strict'
import test from 'node:test'
import { groupContentReactionRows } from './content-reactions.js'

test('content reactions aggregate counts, current-user state, and palette order by target', () => {
  const grouped = groupContentReactionRows([
    { targetType: 'POST', targetId: 7, userId: 12, emoji: '🔥' },
    { targetType: 'POST', targetId: 7, userId: 3, emoji: '👍' },
    { targetType: 'POST', targetId: 7, userId: 12, emoji: '👍' },
    { targetType: 'COMMENT', targetId: 7, userId: 8, emoji: '😂' },
    { targetType: 'PRODUCT', targetId: 7, userId: 4, emoji: '🎉' },
  ], 12)

  assert.deepEqual(grouped.get('POST:7'), [
    { emoji: '👍', count: 2, reactedByMe: true },
    { emoji: '🔥', count: 1, reactedByMe: true },
  ])
  assert.deepEqual(grouped.get('COMMENT:7'), [
    { emoji: '😂', count: 1, reactedByMe: false },
  ])
  assert.deepEqual(grouped.get('PRODUCT:7'), [
    { emoji: '🎉', count: 1, reactedByMe: false },
  ])
})

test('content reactions omit emoji values outside the supported palette', () => {
  const grouped = groupContentReactionRows([
    { targetType: 'MESSAGE', targetId: 9, userId: 2, emoji: '🫠' },
  ], 2)

  assert.equal(grouped.has('MESSAGE:9'), false)
})
