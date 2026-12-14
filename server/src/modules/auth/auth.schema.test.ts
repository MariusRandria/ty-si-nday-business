import assert from 'node:assert/strict'
import test from 'node:test'
import { passwordResetRequestSchema, passwordResetSchema } from './auth.schema.js'

test('normalizes email addresses for password reset requests', () => {
  assert.deepEqual(passwordResetRequestSchema.parse({ email: '  USER@Example.COM  ' }), {
    email: 'user@example.com',
  })
})

test('requires a 64-character hexadecimal reset token and a valid password', () => {
  const validInput = { email: 'user@example.com', token: 'a'.repeat(64), password: 'new-password' }
  assert.equal(passwordResetSchema.safeParse(validInput).success, true)
  assert.equal(passwordResetSchema.safeParse({ ...validInput, token: 'invalid' }).success, false)
  assert.equal(passwordResetSchema.safeParse({ ...validInput, password: 'short' }).success, false)
})
