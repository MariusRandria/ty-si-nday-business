import assert from 'node:assert/strict'
import test from 'node:test'
import {
  MAX_PRODUCT_MEDIA_FILE_SIZE,
  MAX_PRODUCT_MEDIA_FILES,
  persistProductMedia,
  ProductMediaValidationError,
  validateProductMediaFile,
} from './product-media.js'

test('accepts supported media only when the file signature matches its MIME type', () => {
  const jpeg = {
    buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]),
    mimetype: 'image/jpeg',
    originalname: 'presentation.jpg',
    size: 4,
  }
  assert.equal(validateProductMediaFile(jpeg).extension, 'jpg')
  assert.throws(() => validateProductMediaFile({ ...jpeg, mimetype: 'application/pdf' }), ProductMediaValidationError)
})

test('rejects empty or oversized media before persistence', () => {
  const base = { mimetype: 'image/jpeg', originalname: 'photo.jpg' }
  assert.throws(() => validateProductMediaFile({ ...base, buffer: Buffer.alloc(0), size: 0 }), ProductMediaValidationError)
  assert.throws(() => validateProductMediaFile({
    ...base,
    buffer: Buffer.alloc(MAX_PRODUCT_MEDIA_FILE_SIZE + 1),
    size: MAX_PRODUCT_MEDIA_FILE_SIZE + 1,
  }), ProductMediaValidationError)
})

test('limits each product to the configured number of media files', async () => {
  const files = Array.from({ length: MAX_PRODUCT_MEDIA_FILES + 1 }, () => ({
    buffer: Buffer.alloc(0),
    mimetype: 'image/jpeg',
    originalname: 'photo.jpg',
    size: 0,
  }))
  await assert.rejects(persistProductMedia(files), ProductMediaValidationError)
})
