import type { Request, Response } from 'express';
import { z } from 'zod';
import { prisma } from '../../lib/prisma.js';
import type { AuthRequest } from '../auth/auth.middleware.js';
import { notifyUser } from '../notifications/notifications.service.js';

const productSchema = z.object({
  title: z.string().trim().min(2).max(200),
  description: z.string().trim().min(10),
  targetAudience: z.string().trim().min(2),
  salesPitch: z.string().trim().min(5),
  priceMode: z.enum(['FIXED', 'QUOTE']),
  price: z.number().int().safe().positive().nullable(),
  domain: z.string().trim().min(2).max(100),
  sector: z.string().trim().min(2).max(100),
  category: z.string().trim().min(2).max(100),
  leadCommissionAmount: z.number().int().safe().positive(),
  saleCommissionAmount: z.number().int().safe().positive(),
  fullCycleCommissionAmount: z.number().int().safe().positive(),
  status: z.enum(['BROUILLON', 'PUBLIE']).default('BROUILLON'),
}).superRefine((product, context) => {
  if (product.priceMode === 'FIXED' && product.price === null) {
    context.addIssue({ code: 'custom', path: ['price'], message: 'Un prix est requis pour une offre à prix fixe.' });
  }
  if (product.priceMode === 'QUOTE' && product.price !== null) {
    context.addIssue({ code: 'custom', path: ['price'], message: 'Une offre sur devis ne doit pas avoir de prix fixe.' });
  }
});

function serializeProduct<T extends {
  price: bigint | null
  leadCommissionAmount: bigint | null
  saleCommissionAmount: bigint | null
  fullCycleCommissionAmount: bigint | null
}>(product: T) {
  return {
    ...product,
    price: product.price === null ? null : product.price.toString(),
    leadCommissionAmount: product.leadCommissionAmount?.toString() ?? null,
    saleCommissionAmount: product.saleCommissionAmount?.toString() ?? null,
    fullCycleCommissionAmount: product.fullCycleCommissionAmount?.toString() ?? null,
  };
}

export async function listProducts(_request: Request, response: Response) {
  const products = await prisma.product.findMany({
    where: { status: 'PUBLIE' },
    orderBy: { createdAt: 'desc' },
    include: { files: true },
  });
  response.json({ data: products.map(serializeProduct) });
}

export async function listAdminProducts(_request: Request, response: Response) {
  const products = await prisma.product.findMany({ orderBy: { updatedAt: 'desc' } });
  response.json({ data: products.map(serializeProduct) });
}

export async function createProduct(request: AuthRequest, response: Response) {
  const result = productSchema.safeParse(request.body);
  if (!result.success) { response.status(400).json({ error: 'Informations du produit invalides', details: result.error.flatten() }); return; }
  const {
    leadCommissionAmount,
    saleCommissionAmount,
    fullCycleCommissionAmount,
    ...productInput
  } = result.data;
  const slugBase = result.data.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 200) || 'produit';
  let slug = slugBase;
  let suffix = 2;
  while (await prisma.product.findUnique({ where: { slug }, select: { id: true } })) slug = `${slugBase}-${suffix++}`;
  const product = await prisma.product.create({
    data: {
      ...productInput,
      price: productInput.price === null ? null : BigInt(productInput.price),
      leadCommissionAmount: BigInt(leadCommissionAmount),
      saleCommissionAmount: BigInt(saleCommissionAmount),
      fullCycleCommissionAmount: BigInt(fullCycleCommissionAmount),
      slug,
      createdBy: request.user!.id,
      publishedAt: result.data.status === 'PUBLIE' ? new Date() : null,
    },
  });
  if (product.status === 'PUBLIE') await notifyAgents(product.id, product.title, product.createdBy);
  response.status(201).json({ data: serializeProduct(product) });
}

export async function updateProductStatus(request: AuthRequest, response: Response) {
  const id = Number(request.params.id);
  const status = z.enum(['BROUILLON', 'PUBLIE', 'ARCHIVE']).safeParse(request.body.status);
  if (!Number.isInteger(id) || id < 1 || !status.success) { response.status(400).json({ error: 'Identifiant ou statut invalide' }); return; }
  const existing = await prisma.product.findUnique({ where: { id } });
  if (!existing) { response.status(404).json({ error: 'Produit introuvable' }); return; }
  const product = await prisma.product.update({ where: { id }, data: { status: status.data, publishedAt: status.data === 'PUBLIE' ? existing.publishedAt ?? new Date() : null } });
  if (status.data === 'PUBLIE' && existing.status !== 'PUBLIE') await notifyAgents(product.id, product.title, product.createdBy);
  response.json({ data: serializeProduct(product) });
}

async function notifyAgents(productId: number, title: string, actorId: number) {
  try {
    const agents = await prisma.user.findMany({ where: { role: 'AGENT', status: 'ACTIF' }, select: { id: true } });
    if (!agents.length) return;
    await Promise.all(agents.map(({ id }) => notifyUser(id, { type: 'PRODUCT_PUBLISHED', title: 'Nouveau produit publié', body: `${title} est disponible dans le catalogue.`, link: `/products/${productId}`, actorId })));
  } catch (error) { console.error('Failed to notify agents about product:', error); }
}
