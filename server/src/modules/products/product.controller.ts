import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import type { AuthRequest } from '../auth/auth.middleware.js';
import { notifyUser } from '../notifications/notifications.service.js';
import {
  contentReactionTargetKey,
  getContentReactionSummaries,
  isCommunityReactionEmoji,
  removeContentReaction,
  setContentReaction,
} from '../community/content-reactions.js';
import {
  persistProductMedia,
  MAX_PRODUCT_MEDIA_FILES,
  ProductMediaValidationError,
  removePersistedProductMedia,
  type ProductMediaInput,
} from './product-media.js';
import { formatProductReference, parseProductReference } from './product-reference.js';
import { isAvailableForAccompaniedSales } from './product-sales-process.policy.js';

const productSchema = z.object({
  type: z.enum(['SERVICE', 'PRODUCT']).default('SERVICE'),
  salesProcess: z.enum(['ACCOMPANIED', 'QUICK', 'BOTH']).default('ACCOMPANIED'),
  quickSaleMinQuantity: z.number().int().min(1).max(99).default(1),
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().min(10),
  targetAudience: z.string().trim().min(2),
  salesPitch: z.string().trim().min(5),
  priceMode: z.enum(['FIXED', 'QUOTE']),
  price: z.number().int().safe().positive().nullable(),
  domain: z.string().trim().min(2).max(100),
  sector: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(100),
  leadCommissionAmount: z.number().int().safe().positive().nullable().optional(),
  saleCommissionAmount: z.number().int().safe().positive().nullable().optional(),
  fullCycleCommissionAmount: z.number().int().safe().positive().nullable().optional(),
  status: z.enum(['BROUILLON', 'PUBLIE']).default('BROUILLON'),
}).superRefine((product, context) => {
  if (product.priceMode === 'FIXED' && product.price === null) {
    context.addIssue({ code: 'custom', path: ['price'], message: 'Un prix est requis pour une offre à prix fixe.' });
  }
  if (product.priceMode === 'QUOTE' && product.price !== null) {
    context.addIssue({ code: 'custom', path: ['price'], message: 'Une offre sur devis ne doit pas avoir de prix fixe.' });
  }
  if ((product.salesProcess === 'QUICK' || product.salesProcess === 'BOTH') && product.priceMode !== 'FIXED') {
    context.addIssue({ code: 'custom', path: ['priceMode'], message: 'La vente rapide nécessite un prix fixe.' });
  }
  const requiredCommissionFields = product.salesProcess === 'QUICK'
    ? ['fullCycleCommissionAmount'] as const
    : ['leadCommissionAmount', 'saleCommissionAmount', 'fullCycleCommissionAmount'] as const;
  for (const field of requiredCommissionFields) {
    if (product[field] === null || product[field] === undefined) {
      context.addIssue({ code: 'custom', path: [field], message: 'Cette commission est requise pour le parcours sélectionné.' });
    }
  }
});

function parseOptionalFormNumber(value: unknown): number | null {
  return value === undefined || value === null || value === '' ? null : Number(value);
}

function parseProductRequestBody(request: AuthRequest) {
  if (!request.is('multipart/form-data')) return request.body;
  return {
    ...request.body,
    price: parseOptionalFormNumber(request.body.price),
    quickSaleMinQuantity: request.body.quickSaleMinQuantity === undefined ? 1 : Number(request.body.quickSaleMinQuantity),
    leadCommissionAmount: parseOptionalFormNumber(request.body.leadCommissionAmount),
    saleCommissionAmount: parseOptionalFormNumber(request.body.saleCommissionAmount),
    fullCycleCommissionAmount: parseOptionalFormNumber(request.body.fullCycleCommissionAmount),
  };
}

function productSlugBase(title: string): string {
  return title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 200) || 'produit';
}

async function uniqueProductSlug(title: string, excludingId?: number): Promise<string> {
  const slugBase = productSlugBase(title);
  let suffix = 1;
  while (true) {
    const slug = suffix === 1 ? slugBase : `${slugBase}-${suffix}`;
    const existing = await prisma.product.findUnique({ where: { slug }, select: { id: true } });
    if (!existing || existing.id === excludingId) return slug;
    suffix += 1;
  }
}

function serializeProduct<T extends {
  id: number
  price: bigint | null
  leadCommissionAmount: bigint | null
  saleCommissionAmount: bigint | null
  fullCycleCommissionAmount: bigint | null
}>(product: T) {
  return {
    ...product,
    reference: formatProductReference(product.id),
    price: product.price === null ? null : product.price.toString(),
    leadCommissionAmount: product.leadCommissionAmount?.toString() ?? null,
    saleCommissionAmount: product.saleCommissionAmount?.toString() ?? null,
    fullCycleCommissionAmount: product.fullCycleCommissionAmount?.toString() ?? null,
  };
}

export async function listProducts(request: AuthRequest, response: Response) {
  const products = await prisma.product.findMany({
    where: { status: 'PUBLIE' },
    orderBy: { createdAt: 'desc' },
    include: {
      files: { orderBy: { id: 'asc' } },
      _count: { select: { views: true } },
    },
  });
  const reactions = await getContentReactionSummaries(
    products.map(({ id }) => ({ targetType: 'PRODUCT' as const, targetId: id })),
    request.user!.id,
  );
  response.json({
    data: products.map(({ _count, ...product }) => ({
      ...serializeProduct(product),
      visitorCount: _count.views,
      reactions: reactions.get(contentReactionTargetKey({ targetType: 'PRODUCT', targetId: product.id })) ?? [],
    })),
  });
}

export async function searchProductByReference(request: AuthRequest, response: Response) {
  const reference = typeof request.query.reference === 'string' ? request.query.reference : '';
  const productId = parseProductReference(reference);
  if (productId === null) {
    response.json({ data: null });
    return;
  }
  const product = await prisma.product.findFirst({
    where: { id: productId, status: 'PUBLIE' },
    select: {
      id: true,
      title: true,
      description: true,
      targetAudience: true,
      salesPitch: true,
      price: true,
      priceMode: true,
      salesProcess: true,
      type: true,
      domain: true,
      sector: true,
      category: true,
      quickSaleMinQuantity: true,
      leadCommissionAmount: true,
      saleCommissionAmount: true,
      fullCycleCommissionAmount: true,
      status: true,
    },
  });
  response.json({
    data: product && isAvailableForAccompaniedSales(product.salesProcess)
      ? serializeProduct(product)
      : null,
  });
}

export async function registerProductView(request: AuthRequest, response: Response) {
  const productId = Number(request.params.id);
  if (!Number.isInteger(productId) || productId < 1) { response.status(400).json({ error: 'Identifiant de produit invalide.' }); return; }
  const product = await prisma.product.findFirst({
    where: { id: productId, status: 'PUBLIE' },
    select: { id: true },
  });
  if (!product) { response.status(404).json({ error: 'Produit introuvable.' }); return; }
  await prisma.productView.upsert({
    where: { productId_userId: { productId, userId: request.user!.id } },
    update: {},
    create: { productId, userId: request.user!.id },
  });
  const visitorCount = await prisma.productView.count({ where: { productId } });
  response.json({ data: { visitorCount } });
}

export async function updateProductReaction(request: AuthRequest, response: Response) {
  const productId = Number(request.params.id);
  const emoji = request.body?.emoji;
  if (!Number.isInteger(productId) || productId < 1 || !isCommunityReactionEmoji(emoji)) {
    response.status(400).json({ error: 'Réaction ou produit invalide.' });
    return;
  }
  const product = await prisma.product.findFirst({
    where: { id: productId, status: 'PUBLIE' },
    select: { id: true },
  });
  if (!product) { response.status(404).json({ error: 'Produit introuvable.' }); return; }
  const reactions = await setContentReaction({ targetType: 'PRODUCT', targetId: productId }, request.user!.id, emoji);
  response.json({ data: { reactions } });
}

export async function removeProductReaction(request: AuthRequest, response: Response) {
  const productId = Number(request.params.id);
  if (!Number.isInteger(productId) || productId < 1) { response.status(400).json({ error: 'Identifiant de produit invalide.' }); return; }
  const product = await prisma.product.findFirst({
    where: { id: productId, status: 'PUBLIE' },
    select: { id: true },
  });
  if (!product) { response.status(404).json({ error: 'Produit introuvable.' }); return; }
  const reactions = await removeContentReaction({ targetType: 'PRODUCT', targetId: productId }, request.user!.id);
  response.json({ data: { reactions } });
}

export async function listAdminProducts(_request: Request, response: Response) {
  const products = await prisma.product.findMany({
    orderBy: { updatedAt: 'desc' },
    include: { files: { orderBy: { id: 'asc' } } },
  });
  response.json({ data: products.map(serializeProduct) });
}

export async function createProduct(request: AuthRequest, response: Response) {
  const result = productSchema.safeParse(parseProductRequestBody(request));
  if (!result.success) { response.status(400).json({ error: 'Informations du produit invalides', details: result.error.flatten() }); return; }
  const {
    leadCommissionAmount,
    saleCommissionAmount,
    fullCycleCommissionAmount,
    ...productInput
  } = result.data;
  const quickSalesOnly = productInput.salesProcess === 'QUICK';
  const slug = await uniqueProductSlug(result.data.title);
  const uploadedFiles = Array.isArray(request.files) ? request.files as ProductMediaInput[] : [];
  let persistedFiles: Awaited<ReturnType<typeof persistProductMedia>> = [];
  let product;
  try {
    persistedFiles = await persistProductMedia(uploadedFiles);
    product = await prisma.$transaction(async (transaction) => {
      const created = await transaction.product.create({
        data: {
          ...productInput,
          price: productInput.price === null ? null : BigInt(productInput.price),
          leadCommissionAmount: quickSalesOnly || leadCommissionAmount === null || leadCommissionAmount === undefined ? null : BigInt(leadCommissionAmount),
          saleCommissionAmount: quickSalesOnly || saleCommissionAmount === null || saleCommissionAmount === undefined ? null : BigInt(saleCommissionAmount),
          fullCycleCommissionAmount: fullCycleCommissionAmount === null || fullCycleCommissionAmount === undefined ? null : BigInt(fullCycleCommissionAmount),
          slug,
          createdBy: request.user!.id,
          publishedAt: result.data.status === 'PUBLIE' ? new Date() : null,
        },
      });
      if (persistedFiles.length) {
        await transaction.productFile.createMany({
          data: persistedFiles.map(({ fileUrl, fileName }) => ({ productId: created.id, fileUrl, fileName })),
        });
      }
      return transaction.product.findUniqueOrThrow({
        where: { id: created.id },
        include: { files: { orderBy: { id: 'asc' } } },
      });
    });
  } catch (error) {
    if (persistedFiles.length) {
      try {
        await removePersistedProductMedia(persistedFiles);
      } catch (cleanupError) {
        console.error('Failed to clean up product media after product creation failed:', cleanupError);
      }
    }
    if (error instanceof ProductMediaValidationError) {
      response.status(400).json({ error: error.message });
      return;
    }
    throw error;
  }
  if (product.status === 'PUBLIE') await notifyAgents(product.id, product.title, product.createdBy);
  response.status(201).json({ data: serializeProduct(product) });
}

export async function updateProduct(request: AuthRequest, response: Response) {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    response.status(400).json({ error: 'Identifiant de produit invalide.' });
    return;
  }
  const result = productSchema.safeParse(parseProductRequestBody(request));
  if (!result.success) {
    response.status(400).json({ error: 'Informations du produit invalides', details: result.error.flatten() });
    return;
  }
  const existing = await prisma.product.findUnique({ where: { id }, select: { id: true, slug: true, title: true } });
  if (!existing) {
    response.status(404).json({ error: 'Produit introuvable.' });
    return;
  }

  const {
    status: _status,
    price,
    leadCommissionAmount,
    saleCommissionAmount,
    fullCycleCommissionAmount,
    ...productInput
  } = result.data;
  const quickSalesOnly = productInput.salesProcess === 'QUICK';
  const slug = result.data.title === existing.title
    ? existing.slug
    : await uniqueProductSlug(result.data.title, id);
  const uploadedFiles = Array.isArray(request.files) ? request.files as ProductMediaInput[] : [];
  let persistedFiles: Awaited<ReturnType<typeof persistProductMedia>> = [];
  try {
    persistedFiles = await persistProductMedia(uploadedFiles);
    const outcome = await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT id FROM products WHERE id = ${id} FOR UPDATE`;
      const lockedProduct = await transaction.product.findUnique({ where: { id }, select: { id: true } });
      if (!lockedProduct) return { ok: false as const, statusCode: 404 as const, error: 'Produit introuvable.' };

      const existingMediaCount = await transaction.productFile.count({ where: { productId: id } });
      if (existingMediaCount + persistedFiles.length > MAX_PRODUCT_MEDIA_FILES) {
        return { ok: false as const, statusCode: 400 as const, error: `Une offre ne peut pas contenir plus de ${MAX_PRODUCT_MEDIA_FILES} fichiers média.` };
      }

      await transaction.product.update({
        where: { id },
        data: {
          ...productInput,
          price: price === null ? null : BigInt(price),
          leadCommissionAmount: quickSalesOnly || leadCommissionAmount === null || leadCommissionAmount === undefined ? null : BigInt(leadCommissionAmount),
          saleCommissionAmount: quickSalesOnly || saleCommissionAmount === null || saleCommissionAmount === undefined ? null : BigInt(saleCommissionAmount),
          fullCycleCommissionAmount: fullCycleCommissionAmount === null || fullCycleCommissionAmount === undefined ? null : BigInt(fullCycleCommissionAmount),
          slug,
        },
      });
      if (persistedFiles.length) {
        await transaction.productFile.createMany({
          data: persistedFiles.map(({ fileUrl, fileName }) => ({ productId: id, fileUrl, fileName })),
        });
      }
      const product = await transaction.product.findUniqueOrThrow({
        where: { id },
        include: { files: { orderBy: { id: 'asc' } } },
      });
      return { ok: true as const, product };
    });

    if (!outcome.ok) {
      await removePersistedProductMedia(persistedFiles);
      response.status(outcome.statusCode).json({ error: outcome.error });
      return;
    }
    response.json({ data: serializeProduct(outcome.product) });
  } catch (error) {
    if (persistedFiles.length) {
      try {
        await removePersistedProductMedia(persistedFiles);
      } catch (cleanupError) {
        console.error('Failed to clean up product media after product update failed:', cleanupError);
      }
    }
    if (error instanceof ProductMediaValidationError) {
      response.status(400).json({ error: error.message });
      return;
    }
    throw error;
  }
}

export async function updateProductStatus(request: AuthRequest, response: Response) {
  const id = Number(request.params.id);
  const status = z.enum(['BROUILLON', 'PUBLIE', 'ARCHIVE']).safeParse(request.body.status);
  if (!Number.isInteger(id) || id < 1 || !status.success) { response.status(400).json({ error: 'Identifiant ou statut invalide' }); return; }
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) { response.status(404).json({ error: 'Produit introuvable' }); return; }
  const product = await prisma.product.update({
    where: { id },
    data: { status: status.data, publishedAt: status.data === 'PUBLIE' ? existing.publishedAt ?? new Date() : null },
    include: { files: { orderBy: { id: 'asc' } } },
  });
  if (status.data === 'PUBLIE' && existing.status !== 'PUBLIE') await notifyAgents(product.id, product.title, product.createdBy);
  response.json({ data: serializeProduct(product) });
}

export async function deleteAdminProduct(request: AuthRequest, response: Response) {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    response.status(400).json({ error: 'Identifiant de produit invalide.' });
    return;
  }
  const product = await prisma.product.findUnique({
    where: { id },
    select: { files: { select: { fileUrl: true } }, _count: { select: { reports: true } } },
  });
  if (!product) {
    response.status(404).json({ error: 'Produit introuvable.' });
    return;
  }
  if (product._count.reports > 0) {
    response.status(409).json({ error: 'Cette offre est liée à des rapports. Archivez-la pour préserver leur historique.' });
    return;
  }
  const deleted = await prisma.product.deleteMany({ where: { id, reports: { none: {} } } });
  if (!deleted.count) {
    const stillExists = await prisma.product.findUnique({ where: { id }, select: { id: true } });
    response.status(stillExists ? 409 : 404).json({
      error: stillExists
        ? 'Cette offre est liée à des rapports. Archivez-la pour préserver leur historique.'
        : 'Produit introuvable.',
    });
    return;
  }
  const mediaPrefix = '/api/uploads/product-media/';
  const media = product.files.flatMap(({ fileUrl }) => {
    const storageKey = fileUrl.startsWith(mediaPrefix) ? fileUrl.slice(mediaPrefix.length) : '';
    return /^[a-f0-9-]{36}\.(jpg|png|webp|gif|mp4|webm|pdf)$/.test(storageKey) ? [{ storageKey }] : [];
  });
  try {
    await removePersistedProductMedia(media);
  } catch (error) {
    console.error('Unable to remove media after deleting a product:', error);
  }
  response.json({ message: 'Offre supprimée.' });
}

async function notifyAgents(productId: number, title: string, actorId: number) {
  try {
    const agents = await prisma.user.findMany({ where: { role: 'AGENT', status: 'ACTIF' }, select: { id: true } });
    if (!agents.length) return;
    await Promise.all(agents.map(({ id }) => notifyUser(id, { type: 'PRODUCT_PUBLISHED', title: 'Nouveau produit publié', body: `${title} est disponible dans le catalogue.`, link: `/products/${productId}`, actorId })));
  } catch (error) { console.error('Failed to notify agents about product:', error); }
}
