import { randomUUID } from 'node:crypto'
import { mkdir, unlink, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const uploadDirectory = fileURLToPath(new URL('../../../uploads/product-media/', import.meta.url))

export const MAX_PRODUCT_MEDIA_FILES = 6
export const MAX_PRODUCT_MEDIA_FILE_SIZE = 20 * 1024 * 1024

type ProductMediaType = {
  extension: string
  isValid: (buffer: Buffer) => boolean
}

const supportedMediaTypes: Record<string, ProductMediaType> = {
  'image/jpeg': {
    extension: 'jpg',
    isValid: (buffer) => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
  },
  'image/png': {
    extension: 'png',
    isValid: (buffer) => buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
  },
  'image/webp': {
    extension: 'webp',
    isValid: (buffer) => buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP',
  },
  'image/gif': {
    extension: 'gif',
    isValid: (buffer) => ['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString('ascii')),
  },
  'video/mp4': {
    extension: 'mp4',
    isValid: (buffer) => buffer.length >= 12 && buffer.toString('ascii', 4, 8) === 'ftyp',
  },
  'video/webm': {
    extension: 'webm',
    isValid: (buffer) => buffer.length >= 4 && buffer.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])),
  },
  'application/pdf': {
    extension: 'pdf',
    isValid: (buffer) => buffer.subarray(0, 5).toString('ascii') === '%PDF-',
  },
}

export type ProductMediaInput = {
  buffer: Buffer
  mimetype: string
  originalname: string
  size: number
}

export type PersistedProductMedia = {
  fileUrl: string
  fileName: string
  storageKey: string
}

export class ProductMediaValidationError extends Error {}

export function isSupportedProductMediaMimeType(mimeType: string): boolean {
  return Object.hasOwn(supportedMediaTypes, mimeType)
}

export function validateProductMediaFile(file: ProductMediaInput): ProductMediaType {
  if (file.size < 1 || file.size > MAX_PRODUCT_MEDIA_FILE_SIZE || file.buffer.length !== file.size) {
    throw new ProductMediaValidationError('Chaque fichier doit peser entre 1 octet et 20 Mo.')
  }
  const mediaType = Object.hasOwn(supportedMediaTypes, file.mimetype) ? supportedMediaTypes[file.mimetype] : undefined
  if (!mediaType || !mediaType.isValid(file.buffer)) {
    throw new ProductMediaValidationError('Un fichier ne correspond pas à un format média valide.')
  }
  return mediaType
}

export async function persistProductMedia(files: readonly ProductMediaInput[]): Promise<PersistedProductMedia[]> {
  if (files.length > MAX_PRODUCT_MEDIA_FILES) {
    throw new ProductMediaValidationError(`Ajoutez au maximum ${MAX_PRODUCT_MEDIA_FILES} fichiers par offre.`)
  }
  const validatedFiles = files.map((file) => ({ file, mediaType: validateProductMediaFile(file) }))
  const persisted: PersistedProductMedia[] = []
  await mkdir(uploadDirectory, { recursive: true, mode: 0o755 })
  try {
    for (const { file, mediaType } of validatedFiles) {
      const storageKey = `${randomUUID()}.${mediaType.extension}`
      await writeFile(join(uploadDirectory, storageKey), file.buffer, { flag: 'wx', mode: 0o644 })
      const fileName = basename(file.originalname.replace(/\\/g, '/'))
        .replace(/[\u0000-\u001f\u007f"]/g, '_')
        .trim()
        .slice(0, 255) || `support.${mediaType.extension}`
      persisted.push({
        fileUrl: `/api/uploads/product-media/${storageKey}`,
        fileName,
        storageKey,
      })
    }
    return persisted
  } catch (error) {
    await removePersistedProductMedia(persisted)
    throw error
  }
}

export async function removePersistedProductMedia(files: readonly Pick<PersistedProductMedia, 'storageKey'>[]): Promise<void> {
  for (const { storageKey } of files) {
    if (!/^[a-f0-9-]{36}\.(jpg|png|webp|gif|mp4|webm|pdf)$/.test(storageKey)) {
      throw new Error('Invalid product media storage key.')
    }
    try {
      await unlink(join(uploadDirectory, storageKey))
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') continue
      throw error
    }
  }
}
