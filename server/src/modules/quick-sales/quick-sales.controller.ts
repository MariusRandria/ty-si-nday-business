import type { Request, Response } from 'express'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { prisma } from '../../lib/prisma.js'
import type { AuthRequest } from '../auth/auth.middleware.js'
import { encryptPii, decryptPii } from '../collaboration/report-pii.js'
import { writeCollaborationAudit } from '../collaboration/collaboration.audit.js'
import { notifyAdmins, notifyUser } from '../notifications/notifications.service.js'
import { formatProductReference, parseProductReference } from '../products/product-reference.js'
import { toQuickSaleProductFullTextQuery } from './quick-sales.catalog-search.js'
import { calculateQuickSaleCommissionAmount, canCreditQuickSaleCommission, canTransitionQuickSaleStatus, isQuickSaleOffer, isQuickSaleQuantityAllowed } from './quick-sales.policy.js'

const QUICK_SALE_PRODUCT_PAGE_SIZE = 20

const quickSaleProductSearchSchema = z.object({
  q: z.string().trim().max(100).default(''),
  cursor: z.string().regex(/^[1-9]\d*$/).optional(),
})

type QuickSaleProductSearchRow = {
  id: number
  title: string
  price: bigint
  fullCycleCommissionAmount: bigint
  quickSaleMinQuantity: number
}

const createQuickSaleSchema = z.object({
  productId: z.number().int().positive(),
  requestToken: z.string().uuid(),
  customerName: z.string().trim().min(2).max(150),
  customerPhone: z.string().trim().min(7).max(30),
  customerEmail: z.string().trim().email().max(255).optional().or(z.literal('')),
  customerCity: z.string().trim().min(2).max(100),
  deliveryAddress: z.string().trim().max(1000).optional(),
  agentNote: z.string().trim().max(1000).optional(),
  quantity: z.number().int().min(1).max(99).default(1),
})

const updateQuickSaleSchema = z.discriminatedUnion('status', [
  z.object({ status: z.enum(['CONTACTED', 'IN_PROGRESS', 'CANCELLED']) }),
  z.object({
    status: z.literal('COMPLETED'),
    paymentMethod: z.enum(['MVOLA', 'ORANGE_MONEY', 'AIRTEL_MONEY', 'ESPECES']),
    paymentReference: z.string().trim().min(3).max(100),
  }),
])

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'
}

function serializeQuickSale<T extends {
  id: number
  requestToken: string
  customerNameCiphertext: string
  customerPhoneCiphertext: string
  customerEmailCiphertext: string | null
  customerCityCiphertext: string
  deliveryAddressCiphertext: string | null
  agentNoteCiphertext: string | null
  quantity: number
  totalAmount: bigint
  unitPrice: bigint
  commissionAmount: bigint
  commissionTransaction?: { id: number; amount: bigint } | null
}>(sale: T) {
  const {
    requestToken: _requestToken,
    customerNameCiphertext,
    customerPhoneCiphertext,
    customerEmailCiphertext,
    customerCityCiphertext,
    deliveryAddressCiphertext,
    agentNoteCiphertext,
    totalAmount,
    unitPrice,
    commissionAmount,
    commissionTransaction,
    ...publicSale
  } = sale
  return {
    ...publicSale,
    customerName: decryptPii(customerNameCiphertext),
    customerPhone: decryptPii(customerPhoneCiphertext),
    customerEmail: customerEmailCiphertext === null ? null : decryptPii(customerEmailCiphertext),
    customerCity: decryptPii(customerCityCiphertext),
    deliveryAddress: deliveryAddressCiphertext === null ? null : decryptPii(deliveryAddressCiphertext),
    agentNote: agentNoteCiphertext === null ? null : decryptPii(agentNoteCiphertext),
    totalAmount: totalAmount.toString(),
    unitPrice: unitPrice.toString(),
    unitCommissionAmount: commissionAmount.toString(),
    commissionAmount: (commissionTransaction?.amount ?? commissionAmount * BigInt(sale.quantity)).toString(),
    commissionCredited: Boolean(commissionTransaction),
  }
}

const commissionRelation = { commissionTransaction: { select: { id: true, amount: true } } } as const

async function findExistingRequest(requestToken: string, agentId: number) {
  const existing = await prisma.quickSale.findUnique({
    where: { requestToken },
    include: commissionRelation,
  })
  if (!existing) return null
  return existing.agentId === agentId ? existing : false
}

export async function listAgentQuickSales(request: AuthRequest, response: Response) {
  const user = request.user
  if (!user || user.role !== 'AGENT' || user.status !== 'ACTIF') {
    response.status(403).json({ error: 'Cette page est réservée aux agents actifs.' })
    return
  }
  const sales = await prisma.quickSale.findMany({
    where: { agentId: user.id },
    orderBy: { createdAt: 'desc' },
    include: { ...commissionRelation, product: { select: { title: true } } },
  })
  response.json({ data: sales.map(serializeQuickSale) })
}

export async function listQuickSaleProductOptions(request: AuthRequest, response: Response) {
  const user = request.user
  if (!user || user.role !== 'AGENT' || user.status !== 'ACTIF') {
    response.status(403).json({ error: 'Cette page est réservée aux agents actifs.' })
    return
  }

  const result = quickSaleProductSearchSchema.safeParse(request.query)
  if (!result.success) {
    response.status(400).json({ error: 'Recherche de produit invalide.' })
    return
  }

  const search = result.data.q
  const referenceId = parseProductReference(search)
  const fullTextQuery = search && referenceId === null ? toQuickSaleProductFullTextQuery(search) : ''
  if (search && referenceId === null && Array.from(search).length < 3) {
    response.status(400).json({ error: 'Saisissez au moins 3 caractères ou la référence complète du produit.' })
    return
  }
  if (search && referenceId === null && !fullTextQuery) {
    response.json({ data: { items: [], nextCursor: null, hasMore: false } })
    return
  }

  const cursorId = result.data.cursor === undefined ? null : Number(result.data.cursor)
  if (cursorId !== null && (!Number.isSafeInteger(cursorId) || cursorId < 1)) {
    response.status(400).json({ error: 'Curseur de pagination invalide.' })
    return
  }

  const searchCondition = referenceId !== null
    ? Prisma.sql`AND p.id = ${referenceId}`
    : fullTextQuery
      ? Prisma.sql`AND MATCH(p.title) AGAINST (${fullTextQuery} IN BOOLEAN MODE)`
      : Prisma.empty
  const cursorCondition = cursorId === null ? Prisma.empty : Prisma.sql`AND p.id < ${cursorId}`
  const rows = await prisma.$queryRaw<QuickSaleProductSearchRow[]>(Prisma.sql`
    SELECT
      p.id,
      p.title,
      p.price,
      p.full_cycle_commission_amount AS fullCycleCommissionAmount,
      p.quick_sale_min_quantity AS quickSaleMinQuantity
    FROM products AS p
    WHERE p.status = 'PUBLIE'
      AND p.sales_process IN ('QUICK', 'BOTH')
      AND p.price_mode = 'FIXED'
      AND p.price IS NOT NULL
      AND p.full_cycle_commission_amount IS NOT NULL
      ${searchCondition}
      ${cursorCondition}
    ORDER BY p.id DESC
    LIMIT ${QUICK_SALE_PRODUCT_PAGE_SIZE + 1}
  `)

  const hasMore = rows.length > QUICK_SALE_PRODUCT_PAGE_SIZE
  const items = rows.slice(0, QUICK_SALE_PRODUCT_PAGE_SIZE)
  response.json({
    data: {
      items: items.map((product) => ({
        id: product.id,
        reference: formatProductReference(product.id),
        title: product.title,
        price: product.price.toString(),
        fullCycleCommissionAmount: product.fullCycleCommissionAmount.toString(),
        quickSaleMinQuantity: product.quickSaleMinQuantity,
      })),
      nextCursor: hasMore ? String(items[items.length - 1].id) : null,
      hasMore,
    },
  })
}

export async function createAgentQuickSale(request: AuthRequest, response: Response) {
  const user = request.user
  if (!user || user.role !== 'AGENT' || user.status !== 'ACTIF') {
    response.status(403).json({ error: 'Cette action est réservée aux agents actifs.' })
    return
  }
  const result = createQuickSaleSchema.safeParse(request.body)
  if (!result.success) {
    response.status(400).json({ error: 'Informations de vente invalides.', details: result.error.flatten() })
    return
  }

  const { requestToken, ...input } = result.data
  const existingRequest = await findExistingRequest(requestToken, user.id)
  if (existingRequest === false) {
    response.status(409).json({ error: 'Cette référence de demande a déjà été utilisée.' })
    return
  }
  if (existingRequest) {
    response.json({ data: serializeQuickSale(existingRequest) })
    return
  }

  const activeAgent = await prisma.user.findFirst({
    where: { id: user.id, role: 'AGENT', status: 'ACTIF' },
    select: { id: true },
  })
  if (!activeAgent) {
    response.status(403).json({ error: 'Votre compte agent n’est pas actif.' })
    return
  }
  const product = await prisma.product.findFirst({
    where: { id: input.productId, status: 'PUBLIE' },
    select: {
      id: true,
      title: true,
      salesProcess: true,
      priceMode: true,
      price: true,
      fullCycleCommissionAmount: true,
      quickSaleMinQuantity: true,
    },
  })
  if (!product || !isQuickSaleOffer(product)) {
    response.status(400).json({ error: 'Cette offre n’est pas disponible pour une vente rapide.' })
    return
  }
  if (!isQuickSaleQuantityAllowed(input.quantity, product.quickSaleMinQuantity)) {
    response.status(400).json({ error: `La quantité minimale pour cette offre est de ${product.quickSaleMinQuantity} unités.` })
    return
  }

  const totalAmount = product.price! * BigInt(input.quantity)
  if (totalAmount > 9_223_372_036_854_775_807n) {
    response.status(400).json({ error: 'Le montant total de cette commande est trop élevé.' })
    return
  }
  if (calculateQuickSaleCommissionAmount(product.fullCycleCommissionAmount!, input.quantity) === null) {
    response.status(400).json({ error: 'La commission totale de cette commande est trop élevée.' })
    return
  }

  let sale
  try {
    sale = await prisma.$transaction(async (transaction) => {
      const created = await transaction.quickSale.create({
        data: {
          agentId: user.id,
          productId: product.id,
          requestToken,
          productTitle: product.title,
          customerNameCiphertext: encryptPii(input.customerName),
          customerPhoneCiphertext: encryptPii(input.customerPhone),
          customerEmailCiphertext: input.customerEmail ? encryptPii(input.customerEmail) : null,
          customerCityCiphertext: encryptPii(input.customerCity),
          deliveryAddressCiphertext: input.deliveryAddress ? encryptPii(input.deliveryAddress) : null,
          agentNoteCiphertext: input.agentNote ? encryptPii(input.agentNote) : null,
          quantity: input.quantity,
          unitPrice: product.price!,
          totalAmount,
          commissionAmount: product.fullCycleCommissionAmount!,
        },
        include: { ...commissionRelation, product: { select: { title: true } } },
      })
      await writeCollaborationAudit(transaction, {
        actorId: user.id,
        actorRole: user.role,
        action: 'QUICK_SALE_CREATED',
        entityType: 'QuickSale',
        entityId: created.id,
        metadata: { productId: product.id, quantity: input.quantity, totalAmount: totalAmount.toString() },
        newValues: { status: 'NEW' },
        ip: request.ip ?? null,
        userAgent: request.get('user-agent') ?? null,
      })
      return created
    })
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const duplicate = await findExistingRequest(requestToken, user.id)
      if (duplicate) {
        response.json({ data: serializeQuickSale(duplicate) })
        return
      }
      if (duplicate === false) {
        response.status(409).json({ error: 'Cette référence de demande a déjà été utilisée.' })
        return
      }
    }
    throw error
  }

  await notifyAdmins({
    type: 'REPORT_SUBMITTED',
    title: 'Nouvelle vente rapide à traiter',
    body: `${sale.productTitle} · commande #${sale.id}`,
    link: '/admin-quick-sales',
    actorId: user.id,
  })
  response.status(201).json({ data: serializeQuickSale(sale) })
}

export async function listAdminQuickSales(_request: Request, response: Response) {
  const sales = await prisma.quickSale.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      ...commissionRelation,
      agent: { select: { id: true, email: true, agentProfile: { select: { firstName: true, lastName: true, phone: true, city: true } } } },
      completedBy: { select: { id: true, email: true } },
      paidBy: { select: { id: true, email: true } },
    },
  })
  response.json({ data: sales.map(serializeQuickSale) })
}

export async function updateAdminQuickSale(request: AuthRequest, response: Response) {
  const id = Number(request.params.id)
  if (!Number.isSafeInteger(id) || id < 1) {
    response.status(400).json({ error: 'Identifiant de vente invalide.' })
    return
  }
  const result = updateQuickSaleSchema.safeParse(request.body)
  if (!result.success) {
    response.status(400).json({ error: 'Mise à jour de la vente invalide.', details: result.error.flatten() })
    return
  }

  const update = result.data
  const outcome = await prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT id FROM quick_sales WHERE id = ${id} FOR UPDATE`
    const current = await transaction.quickSale.findUnique({
      where: { id },
      include: commissionRelation,
    })
    if (!current) return { ok: false as const, error: 'Vente rapide introuvable.', statusCode: 404 as const }
    if (!canTransitionQuickSaleStatus(current.status, update.status)) {
      return { ok: false as const, error: 'Cette transition de statut n’est pas autorisée.', statusCode: 409 as const }
    }

    const totalCommissionAmount = calculateQuickSaleCommissionAmount(current.commissionAmount, current.quantity)
    if (update.status === 'COMPLETED' && totalCommissionAmount === null) {
      return { ok: false as const, error: 'La commission totale dépasse le montant maximal autorisé.', statusCode: 409 as const }
    }

    if (update.status === 'COMPLETED' && !canCreditQuickSaleCommission({
      status: current.status,
      paymentReference: update.paymentReference,
      paymentMethod: update.paymentMethod,
      commissionAmount: totalCommissionAmount!,
      alreadyCredited: Boolean(current.commissionTransaction),
    })) {
      return { ok: false as const, error: 'Vérifiez que la vente est en cours, que le paiement est identifié et que la commission n’a pas déjà été créditée.', statusCode: 409 as const }
    }

    const now = new Date()
    const updatedSale = await transaction.quickSale.update({
      where: { id },
      data: update.status === 'COMPLETED'
        ? {
          status: 'COMPLETED',
          paymentMethod: update.paymentMethod,
          paymentReference: update.paymentReference,
          completedAt: now,
          paidAt: now,
          completedById: request.user!.id,
          paidById: request.user!.id,
        }
        : { status: update.status },
      include: { ...commissionRelation, agent: { select: { id: true, email: true, agentProfile: { select: { firstName: true, lastName: true, phone: true, city: true } } } } },
    })

    if (update.status === 'COMPLETED') {
      await transaction.transaction.create({
        data: {
          agentId: current.agentId,
          type: 'GAIN_VENTE_RAPIDE',
          amount: totalCommissionAmount!,
          quickSaleId: current.id,
          note: `Commission vente rapide · ${current.productTitle} · ${current.commissionAmount.toString()} Ar × ${current.quantity} · vente #${current.id}.`,
        },
      })
    }

    const completed = update.status === 'COMPLETED'
      ? await transaction.quickSale.findUniqueOrThrow({
        where: { id },
        include: { ...commissionRelation, agent: { select: { id: true, email: true, agentProfile: { select: { firstName: true, lastName: true, phone: true, city: true } } } } },
      })
      : updatedSale

    await writeCollaborationAudit(transaction, {
      actorId: request.user!.id,
      actorRole: request.user!.role,
      action: update.status === 'COMPLETED' ? 'QUICK_SALE_COMPLETED_AND_COMMISSION_CREDITED' : 'QUICK_SALE_STATUS_CHANGED',
      entityType: 'QuickSale',
      entityId: current.id,
      metadata: {
        ...(update.status === 'COMPLETED'
          ? {
            paymentMethod: update.paymentMethod,
            totalAmount: current.totalAmount.toString(),
            unitCommissionAmount: current.commissionAmount.toString(),
            commissionAmount: totalCommissionAmount!.toString(),
          }
          : {}),
      },
      oldValues: { status: current.status },
      newValues: { status: update.status },
      ip: request.ip ?? null,
      userAgent: request.get('user-agent') ?? null,
    })

    return { ok: true as const, sale: completed, agentId: current.agentId }
  })

  if (!outcome.ok) {
    response.status(outcome.statusCode).json({ error: outcome.error })
    return
  }
  await notifyUser(outcome.agentId, {
    type: 'REPORT_REVIEWED',
    title: 'Mise à jour de votre vente rapide',
    body: outcome.sale.status === 'COMPLETED'
      ? `Vente #${outcome.sale.id} terminée. La commission a été créditée à votre portefeuille.`
      : `Vente #${outcome.sale.id} : statut mis à jour (${outcome.sale.status}).`,
    link: '/quick-sales',
    actorId: request.user!.id,
  })
  response.json({ data: serializeQuickSale(outcome.sale) })
}
