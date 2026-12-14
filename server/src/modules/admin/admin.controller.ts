import bcrypt from 'bcryptjs';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Request, Response } from 'express';
import { fileURLToPath } from 'node:url';
import { Prisma } from '@prisma/client';
import { env } from '../../config/env.js';
import { isEmailDeliveryConfigured, sendAgentApprovalEmail, sendWithdrawalStatusEmail } from '../../lib/email.js';
import { prisma } from '../../lib/prisma.js';
import { decryptReportPii } from '../collaboration/report-pii.js';
import { writeCollaborationAudit } from '../collaboration/collaboration.audit.js';
import type { AuthRequest } from '../auth/auth.middleware.js';
import { notifyUser } from '../notifications/notifications.service.js';
import { commissionAmountForReportType, safeCommissionNumber } from '../products/product-commission.js';
import { getWithdrawalProofExtension } from './withdrawal-proof.js';

const ACTIVATION_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

async function createActivationToken(transaction: Prisma.TransactionClient, userId: number, tokenHash: string) {
  const now = new Date();
  await transaction.activationToken.updateMany({
    where: { userId, type: 'ACTIVATION', usedAt: null },
    data: { usedAt: now },
  });
  await transaction.activationToken.create({
    data: {
      userId,
      tokenHash,
      type: 'ACTIVATION',
      expiresAt: new Date(now.getTime() + ACTIVATION_TOKEN_TTL_MS),
    },
  });
}

function getActivationUrl(email: string, token: string) {
  const url = new URL('/', env.agentAppUrl);
  url.searchParams.set('activationEmail', email);
  url.searchParams.set('activationToken', token);
  return url.toString();
}

const COMMISSION_CONFIG = {
  LEAD: { key: 'report_lead_amount', fallback: 50000, label: 'apport de contact' },
  PROVIDED_CONTACT: { key: 'report_sale_amount', fallback: 100000, label: 'vente d’un contact fourni' },
  FULL_CYCLE: { label: 'prospection et vente' },
} as const;

type AdminDashboardActivityRow = { eventDay: Date | string; metric: string; total: bigint | number | string };
type AdminDashboardFinanceRow = { eventDay: Date | string; metric: string; total: bigint | number | string };

function dashboardDateKey(value: Date | string) {
  return value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
}

export async function getAdminDashboard(request: Request, response: Response) {
  const requestedDays = typeof request.query.days === 'string' ? Number(request.query.days) : 30;
  if (![7, 30, 90].includes(requestedDays)) {
    response.status(400).json({ error: 'Période invalide. Choisissez 7, 30 ou 90 jours.' });
    return;
  }
  const periodDays = requestedDays as 7 | 30 | 90;
  const dayMs = 24 * 60 * 60 * 1000;
  const antananarivoOffsetMs = 3 * 60 * 60 * 1000;
  const nowInAntananarivo = new Date(Date.now() + antananarivoOffsetMs);
  const localTodayStart = Date.UTC(nowInAntananarivo.getUTCFullYear(), nowInAntananarivo.getUTCMonth(), nowInAntananarivo.getUTCDate());
  const periodStart = new Date(localTodayStart - (periodDays - 1) * dayMs - antananarivoOffsetMs);
  const periodEnd = new Date(localTodayStart + dayMs - antananarivoOffsetMs);
  const dateKeys = Array.from({ length: periodDays }, (_, index) => new Date(localTodayStart - (periodDays - index - 1) * dayMs).toISOString().slice(0, 10));

  const [applications, reports, withdrawals, subscriptions, ordersToReview, contentReports, agents, paid, activityRows, financeRows, recentReports, recentApplications, recentWithdrawals, recentDeals, recentOrders, recentPosts] = await Promise.all([
    prisma.application.count({ where: { status: { in: ['RECUE', 'EN_EXAMEN'] } } }),
    prisma.report.count({ where: { status: { in: ['BROUILLON', 'SOUMIS', 'EN_VERIFICATION', 'A_COMPLETER'] } } }),
    prisma.withdrawal.count({ where: { status: { in: ['DEMANDE', 'APPROUVE'] } } }),
    prisma.subscriptionRequest.count({ where: { status: 'PENDING' } }),
    prisma.marketplaceOrder.count({ where: { sellerId: null, paymentStatus: 'A_CONFIRMER', status: { not: 'ANNULEE' } } }),
    prisma.contentReport.count({ where: { status: 'OUVERT' } }),
    prisma.user.count({ where: { role: 'AGENT', status: 'ACTIF' } }),
    prisma.withdrawal.aggregate({ where: { status: 'PAYE' }, _sum: { amount: true } }),
    prisma.$queryRaw<AdminDashboardActivityRow[]>(Prisma.sql`
      SELECT DATE(DATE_ADD(event_date, INTERVAL 3 HOUR)) AS eventDay, metric, COUNT(*) AS total
      FROM (
        SELECT created_at AS event_date, 'agents' AS metric FROM users WHERE role = 'AGENT' AND created_at >= ${periodStart} AND created_at < ${periodEnd}
        UNION ALL SELECT created_at, 'applications' FROM applications WHERE created_at >= ${periodStart} AND created_at < ${periodEnd}
        UNION ALL SELECT created_at, 'reports' FROM reports WHERE created_at >= ${periodStart} AND created_at < ${periodEnd}
        UNION ALL SELECT declared_at, 'collaborations' FROM collaboration_deals WHERE declared_at >= ${periodStart} AND declared_at < ${periodEnd}
        UNION ALL SELECT created_at, 'orders' FROM marketplace_orders WHERE created_at >= ${periodStart} AND created_at < ${periodEnd}
        UNION ALL SELECT created_at, 'community' FROM posts WHERE created_at >= ${periodStart} AND created_at < ${periodEnd}
        UNION ALL SELECT created_at, 'community' FROM comments WHERE created_at >= ${periodStart} AND created_at < ${periodEnd}
        UNION ALL SELECT created_at, 'reactions' FROM content_reactions WHERE target_type IN ('POST', 'COMMENT') AND created_at >= ${periodStart} AND created_at < ${periodEnd}
        UNION ALL SELECT created_at, 'messages' FROM direct_messages WHERE deleted_at IS NULL AND created_at >= ${periodStart} AND created_at < ${periodEnd}
        UNION ALL SELECT viewed_at, 'catalogViews' FROM product_views WHERE viewed_at >= ${periodStart} AND viewed_at < ${periodEnd}
      ) AS platform_events
      GROUP BY DATE(DATE_ADD(event_date, INTERVAL 3 HOUR)), metric
      ORDER BY eventDay ASC
    `),
    prisma.$queryRaw<AdminDashboardFinanceRow[]>(Prisma.sql`
      SELECT DATE(DATE_ADD(event_date, INTERVAL 3 HOUR)) AS eventDay, metric, SUM(amount) AS total
      FROM (
        SELECT paid_at AS event_date, 'commissions' AS metric, amount FROM collaboration_commissions WHERE status = 'PAID' AND paid_at IS NOT NULL AND paid_at >= ${periodStart} AND paid_at < ${periodEnd}
        UNION ALL SELECT decided_at, 'withdrawals', amount FROM withdrawals WHERE status = 'PAYE' AND decided_at IS NOT NULL AND decided_at >= ${periodStart} AND decided_at < ${periodEnd}
        UNION ALL SELECT paid_at, 'marketplace', COALESCE(total_amount, items_amount) FROM marketplace_orders WHERE seller_id IS NULL AND payment_status = 'PAYE' AND paid_at IS NOT NULL AND paid_at >= ${periodStart} AND paid_at < ${periodEnd}
      ) AS platform_payments
      GROUP BY DATE(DATE_ADD(event_date, INTERVAL 3 HOUR)), metric
      ORDER BY eventDay ASC
    `),
    prisma.report.findMany({ take: 6, orderBy: { createdAt: 'desc' }, select: { id: true, companyName: true, status: true, createdAt: true, agent: { select: { email: true, agentProfile: { select: { firstName: true, lastName: true } } } } } }),
    prisma.application.findMany({ take: 6, orderBy: { createdAt: 'desc' }, select: { id: true, fullName: true, status: true, createdAt: true } }),
    prisma.withdrawal.findMany({ take: 6, orderBy: { createdAt: 'desc' }, select: { id: true, amount: true, status: true, createdAt: true, agent: { select: { email: true, agentProfile: { select: { firstName: true, lastName: true } } } } } }),
    prisma.collaborationDeal.findMany({ take: 6, orderBy: { declaredAt: 'desc' }, select: { id: true, status: true, declaredAt: true, report: { select: { companyName: true } } } }),
    prisma.marketplaceOrder.findMany({ where: { sellerId: null }, take: 6, orderBy: { createdAt: 'desc' }, select: { id: true, status: true, paymentStatus: true, createdAt: true, totalAmount: true, itemsAmount: true } }),
    prisma.post.findMany({ take: 6, orderBy: { createdAt: 'desc' }, select: { id: true, title: true, isHidden: true, createdAt: true } }),
  ]);

  const activityByDay = new Map(dateKeys.map((date) => [date, {
    date, agents: 0, applications: 0, reports: 0, collaborations: 0, orders: 0, community: 0, reactions: 0, messages: 0, catalogViews: 0,
  }]));
  for (const row of activityRows) {
    const point = activityByDay.get(dashboardDateKey(row.eventDay));
    if (!point) continue;
    const count = Number(row.total);
    switch (row.metric) {
      case 'agents': point.agents += count; break;
      case 'applications': point.applications += count; break;
      case 'reports': point.reports += count; break;
      case 'collaborations': point.collaborations += count; break;
      case 'orders': point.orders += count; break;
      case 'community': point.community += count; break;
      case 'reactions': point.reactions += count; break;
      case 'messages': point.messages += count; break;
      case 'catalogViews': point.catalogViews += count; break;
    }
  }
  const financeByDay = new Map(dateKeys.map((date) => [date, { date, commissions: 0, withdrawals: 0, marketplace: 0 }]));
  for (const row of financeRows) {
    const point = financeByDay.get(dashboardDateKey(row.eventDay));
    if (!point) continue;
    const amount = Number(row.total);
    if (row.metric === 'commissions') point.commissions += amount;
    if (row.metric === 'withdrawals') point.withdrawals += amount;
    if (row.metric === 'marketplace') point.marketplace += amount;
  }
  const activityTrend = [...activityByDay.values()];
  const financeTrend = [...financeByDay.values()];
  const sumActivity = (key: 'agents' | 'applications' | 'reports' | 'collaborations' | 'orders' | 'community' | 'reactions' | 'messages' | 'catalogViews') => activityTrend.reduce((sum, point) => sum + point[key], 0);
  const periodStats = {
    newAgents: sumActivity('agents'),
    applications: sumActivity('applications'),
    reports: sumActivity('reports'),
    collaborations: sumActivity('collaborations'),
    orders: sumActivity('orders'),
    communityActions: sumActivity('community') + sumActivity('reactions'),
    messages: sumActivity('messages'),
    catalogViews: sumActivity('catalogViews'),
    paidToAgents: financeTrend.reduce((sum, point) => sum + point.commissions + point.withdrawals, 0),
    marketplacePaid: financeTrend.reduce((sum, point) => sum + point.marketplace, 0),
  };
  const recentActivity = [
    ...recentReports.map((item) => ({ id: `report-${item.id}`, kind: 'Rapport', title: item.companyName, detail: item.agent.agentProfile ? `${item.agent.agentProfile.firstName} ${item.agent.agentProfile.lastName}` : item.agent.email, status: item.status, createdAt: item.createdAt, view: 'admin-reports' })),
    ...recentApplications.map((item) => ({ id: `application-${item.id}`, kind: 'Candidature', title: item.fullName, detail: 'Nouvelle candidature', status: item.status, createdAt: item.createdAt, view: 'admin-applications' })),
    ...recentWithdrawals.map((item) => ({ id: `withdrawal-${item.id}`, kind: 'Retrait', title: `${Number(item.amount).toLocaleString('fr-FR')} Ar`, detail: item.agent.agentProfile ? `${item.agent.agentProfile.firstName} ${item.agent.agentProfile.lastName}` : item.agent.email, status: item.status, createdAt: item.createdAt, view: 'admin-withdrawals' })),
    ...recentDeals.map((item) => ({ id: `deal-${item.id}`, kind: 'Collaboration', title: item.report.companyName, detail: 'Dossier de collaboration', status: item.status, createdAt: item.declaredAt, view: 'admin-collaboration' })),
    ...recentOrders.map((item) => ({ id: `order-${item.id}`, kind: 'Commande', title: `Commande #${item.id}`, detail: `${Number(item.totalAmount ?? item.itemsAmount).toLocaleString('fr-FR')} Ar`, status: item.paymentStatus, createdAt: item.createdAt, view: 'admin-marketplace' })),
    ...recentPosts.map((item) => ({ id: `post-${item.id}`, kind: 'Communauté', title: item.title, detail: 'Publication communautaire', status: item.isHidden ? 'ARCHIVEE' : 'EN_LIGNE', createdAt: item.createdAt, view: 'admin-community' })),
  ].sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime()).slice(0, 12);
  response.json({
    data: {
      periodDays,
      periodStart: dateKeys[0],
      pendingApplications: applications,
      pendingReports: reports,
      pendingWithdrawals: withdrawals,
      pendingSubscriptions: subscriptions,
      pendingOrders: ordersToReview,
      openContentReports: contentReports,
      activeAgents: agents,
      totalPaid: Number(paid._sum.amount ?? 0),
      periodStats,
      activityTrend: activityTrend.map(({ messages: _messages, catalogViews: _catalogViews, reactions: _reactions, ...point }) => point),
      engagementTrend: activityTrend.map(({ date, catalogViews, messages, reactions }) => ({ date, catalogViews, messages, reactions })),
      financeTrend,
      recentActivity,
    },
  });
}

export async function listApplications(_request: Request, response: Response) {
  const applications = await prisma.application.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      reviewer: { select: { email: true } },
      user: { select: { id: true, status: true } },
    },
  });
  response.json({
    data: applications.map(({ candidatePasswordHash: _candidatePasswordHash, user, ...application }) => ({
      ...application,
      userId: user?.id ?? null,
      userStatus: user?.status ?? null,
    })),
  });
}

export async function updateAgentStatus(request: AuthRequest, response: Response) {
  const id = Number(request.params.id);
  const body = request.body as { status?: unknown; reason?: unknown };
  const status = body?.status;
  const nextStatus = status === 'ACTIF' ? 'ACTIF' : 'SUSPENDU';
  const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
  if (!Number.isInteger(id) || id < 1 || !status || !['ACTIF', 'SUSPENDU'].includes(String(status))
    || reason.length < 10 || reason.length > 2000) {
    response.status(400).json({ error: 'Identifiant ou statut d’agent invalide' });
    return;
  }
  const outcome = await prisma.$transaction(async (transaction) => {
    const user = await transaction.user.findUnique({ where: { id }, select: { id: true, role: true, status: true } });
    if (!user || user.role !== 'AGENT') return null;
    if (user.status === nextStatus) return { unchanged: true as const }
    const updated = await transaction.user.update({
      where: { id },
      data: { status: nextStatus },
      select: { id: true, status: true, email: true },
    });
    await writeCollaborationAudit(transaction, {
      actorId: request.user?.id,
      actorRole: request.user?.role,
      action: nextStatus === 'SUSPENDU' ? 'AGENT_SUSPENDED_BY_ADMIN' : 'AGENT_REACTIVATED_BY_ADMIN',
      entityType: 'User',
      entityId: id,
      oldValues: { status: user.status },
      newValues: { status: nextStatus },
      metadata: reason ? { reason } : undefined,
      ip: request.ip ?? null,
      userAgent: request.get('user-agent') ?? null,
    });
    return { unchanged: false as const, updated }
  });
  if (!outcome) {
    response.status(404).json({ error: 'Compte agent introuvable' });
    return;
  }
  if (outcome.unchanged) {
    response.status(409).json({ error: 'Le compte possède déjà ce statut.' });
    return;
  }
  const updated = outcome.updated;
  response.json({
    data: updated,
    message: nextStatus === 'SUSPENDU' ? 'Compte agent suspendu. Il ne peut plus se connecter tant qu’il n’est pas réactivé.' : 'Compte agent réactivé. Il peut de nouveau se connecter.',
  });
}

export async function updateApplication(request: AuthRequest, response: Response) {
  const id = Number(request.params.id);
  const { status, decisionReason } = request.body as { status?: 'EN_EXAMEN' | 'ACCEPTEE' | 'REFUSEE'; decisionReason?: string };
  if (!Number.isInteger(id) || id < 1 || !status || !['EN_EXAMEN', 'ACCEPTEE', 'REFUSEE'].includes(status) || (status === 'REFUSEE' && !decisionReason?.trim())) { response.status(400).json({ error: 'Statut, motif ou identifiant invalide' }); return; }
  const existing = await prisma.application.findUnique({ where: { id } });
  if (!existing) { response.status(404).json({ error: 'Candidature introuvable' }); return; }
  if (status === 'ACCEPTEE') {
    if (!isEmailDeliveryConfigured()) {
      response.status(503).json({ error: 'Impossible d’accepter la candidature : l’envoi des emails n’est pas configuré.' });
      return;
    }
    const email = existing.email.trim().toLowerCase();
    const rawActivationToken = randomBytes(32).toString('hex');
    const activationTokenHash = await bcrypt.hash(rawActivationToken, 12);
    const initialPasswordHash = await bcrypt.hash(randomUUID(), 12);
    try {
      const { application, activationRequired } = await prisma.$transaction(async (transaction) => {
        let userId = existing.userId;
        let activationRequired = true;
        let roleAssigned = false;
        if (userId) {
          const linkedUser = await transaction.user.findUnique({ where: { id: userId }, select: { id: true, status: true } });
          if (!linkedUser) throw new Error('Le compte associé à cette candidature est introuvable.');
          if (linkedUser.status === 'ACTIF') {
            activationRequired = false;
          } else {
            await transaction.user.update({
              where: { id: userId },
              data: { passwordHash: initialPasswordHash, status: 'EN_ATTENTE_ACTIVATION' },
            });
            await createActivationToken(transaction, userId, activationTokenHash);
          }
        } else {
          const [firstName, ...lastNameParts] = existing.fullName.trim().split(/\s+/);
          const lastName = lastNameParts.join(' ') || firstName;
          const user = await transaction.user.create({
            data: {
              email,
              passwordHash: initialPasswordHash,
              role: 'AGENT',
              status: 'EN_ATTENTE_ACTIVATION',
              agentProfile: {
                create: {
                  firstName,
                  lastName,
                  phone: existing.phone,
                  city: existing.city,
                  cguAcceptedAt: existing.consent ? existing.createdAt : null,
                },
              },
            },
          });
          userId = user.id;
          roleAssigned = true;
          await createActivationToken(transaction, userId, activationTokenHash);
        }
        const application = await transaction.application.update({
          where: { id },
          data: { status, decisionReason: decisionReason ?? null, userId, candidatePasswordHash: null, reviewedBy: request.user?.id },
          select: { id: true, status: true, userId: true, decisionReason: true, reviewedBy: true, createdAt: true, updatedAt: true },
        });
        if (roleAssigned && userId) {
          await writeCollaborationAudit(transaction, {
            actorId: request.user?.id,
            actorRole: request.user?.role,
            action: 'USER_ROLE_ASSIGNED',
            entityType: 'User',
            entityId: userId,
            oldValues: { role: null },
            newValues: { role: 'AGENT' },
            metadata: { applicationId: id },
            ip: request.ip ?? null,
            userAgent: request.get('user-agent') ?? null,
          });
        }
        return { application, activationRequired };
      });
      if (application.userId) {
        await notifyUser(application.userId, {
          type: 'APPLICATION_APPROVED',
          title: 'Votre candidature agent est acceptée',
          body: activationRequired
            ? 'Activez votre compte depuis le lien reçu par email pour créer votre mot de passe.'
            : 'Votre candidature est acceptée. Vous pouvez accéder à votre espace agent.',
          link: '/profile',
          actorId: request.user!.id,
        });
      }
      try {
        await sendAgentApprovalEmail(
          email,
          existing.fullName,
          activationRequired ? getActivationUrl(email, rawActivationToken) : undefined,
        );
      } catch (error) {
        console.error('Unable to send agent application approval email:', error);
        response.status(502).json({
          error: 'Candidature acceptée, mais l’email de confirmation n’a pas pu être envoyé. Utilisez « Renvoyer l’email » pour réessayer.',
          data: application,
        });
        return;
      }
      response.json({
        data: {
          ...application,
          userStatus: activationRequired ? 'EN_ATTENTE_ACTIVATION' : 'ACTIF',
        },
        message: activationRequired
          ? 'Candidature acceptée. Un email de confirmation avec le lien de création du mot de passe a été envoyé.'
          : 'Candidature acceptée. Un email de confirmation a été envoyé.',
      });
    } catch (error) {
      if (!isUniqueConstraintError(error)) throw error;
      response.status(409).json({ error: 'Un compte agent existe déjà avec cet email ou ce téléphone.' });
    }
    return;
  }
  const application = await prisma.application.update({
    where: { id },
    data: { status, decisionReason: decisionReason ?? null, candidatePasswordHash: status === 'REFUSEE' ? null : existing.candidatePasswordHash, reviewedBy: request.user?.id },
    select: { id: true, status: true, userId: true, decisionReason: true, reviewedBy: true, createdAt: true, updatedAt: true },
  });
  response.json({ data: application });
}

export async function resendApplicationApprovalEmail(request: AuthRequest, response: Response) {
  const id = Number(request.params.id);
  if (!Number.isInteger(id) || id < 1) {
    response.status(400).json({ error: 'Identifiant de candidature invalide.' });
    return;
  }
  if (!isEmailDeliveryConfigured()) {
    response.status(503).json({ error: 'L’envoi des emails n’est pas configuré.' });
    return;
  }

  const application = await prisma.application.findUnique({
    where: { id },
    include: { user: { select: { id: true, status: true } } },
  });
  if (!application || application.status !== 'ACCEPTEE' || !application.user) {
    response.status(409).json({ error: 'Cette candidature acceptée ne possède pas de compte agent à notifier.' });
    return;
  }

  let activationUrl: string | undefined;
  if (application.user.status === 'EN_ATTENTE_ACTIVATION') {
    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = await bcrypt.hash(rawToken, 12);
    await prisma.$transaction(async (transaction) => createActivationToken(transaction, application.user!.id, tokenHash));
    activationUrl = getActivationUrl(application.email.trim().toLowerCase(), rawToken);
  } else if (application.user.status !== 'ACTIF') {
    response.status(409).json({ error: 'Le compte agent est suspendu. Réactivez-le avant de renvoyer l’email.' });
    return;
  }

  try {
    await sendAgentApprovalEmail(application.email, application.fullName, activationUrl);
  } catch (error) {
    console.error('Unable to resend agent application approval email:', error);
    response.status(502).json({ error: 'L’email de confirmation n’a pas pu être envoyé. Vérifiez la configuration SMTP.' });
    return;
  }

  response.json({ message: 'Email de confirmation renvoyé.' });
}

export async function listReports(_request: Request, response: Response) {
  const reports = await prisma.report.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      agent: { include: { agentProfile: true } },
      product: { select: { title: true } },
      gainTransaction: { select: { amount: true } },
      statusHistory: {
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { email: true, agentProfile: { select: { firstName: true, lastName: true } } } } },
      },
    },
  });
  response.json({
    data: reports.map(({ gainTransaction, ...report }) => ({
      ...decryptReportPii(report),
      commissionAmount: report.commissionAmount !== null
        ? Number(report.commissionAmount)
        : gainTransaction ? Number(gainTransaction.amount) : undefined,
    })),
  });
}

export async function updateReport(request: AuthRequest, response: Response) {
  const id = Number(request.params.id);
  const { status, rejectionReason, contractSigned } = request.body as { status?: 'VALIDE' | 'REJETE' | 'A_COMPLETER' | 'PAYE'; rejectionReason?: string; contractSigned?: boolean };
  if (!Number.isInteger(id) || id < 1 || !status || !['VALIDE', 'REJETE', 'A_COMPLETER', 'PAYE'].includes(status) || (status === 'REJETE' && !rejectionReason?.trim())) {
    response.status(400).json({ error: 'Statut ou motif invalide' });
    return;
  }
  if (contractSigned !== undefined && typeof contractSigned !== 'boolean') {
    response.status(400).json({ error: 'La confirmation de signature est invalide.' });
    return;
  }

  const currentReport = await prisma.report.findUnique({
    where: { id },
    include: {
      product: {
        select: {
          leadCommissionAmount: true,
          saleCommissionAmount: true,
          fullCycleCommissionAmount: true,
        },
      },
    },
  });
  if (!currentReport) { response.status(404).json({ error: 'Rapport introuvable' }); return; }

  if (status === 'VALIDE' && contractSigned !== true && !currentReport.contractSigned) {
    response.status(400).json({ error: 'Confirmez la signature du contrat avant de valider ce rapport.' });
    return;
  }

  if (status === 'VALIDE' && !['BROUILLON', 'SOUMIS', 'EN_VERIFICATION', 'A_COMPLETER'].includes(currentReport.status)) {
    response.status(409).json({ error: 'Seul un rapport en attente peut être validé.' });
    return;
  }

  if (status === 'PAYE' && currentReport.status !== 'VALIDE') {
    response.status(409).json({ error: 'Seul un rapport validé peut être payé.' });
    return;
  }

  if (status === 'REJETE' && !['BROUILLON', 'SOUMIS', 'EN_VERIFICATION', 'A_COMPLETER'].includes(currentReport.status)) {
    response.status(409).json({ error: 'Seul un rapport en attente peut être rejeté.' });
    return;
  }

  if (status === 'A_COMPLETER' && !['BROUILLON', 'SOUMIS', 'EN_VERIFICATION', 'A_COMPLETER'].includes(currentReport.status)) {
    response.status(409).json({ error: 'Seul un rapport en attente peut être retourné pour complément.' });
    return;
  }

  if (status === 'VALIDE') {
    const duplicate = await prisma.report.findFirst({
      where: {
        agentId: currentReport.agentId,
        ...(currentReport.productId !== null
          ? { productId: currentReport.productId }
          : { productId: null, customServiceDescription: currentReport.customServiceDescription }),
        companyNameNormalized: currentReport.companyNameNormalized,
        id: { not: id },
        status: { in: ['BROUILLON', 'SOUMIS', 'EN_VERIFICATION', 'VALIDE', 'PAYE', 'A_COMPLETER'] },
      },
    });
    if (duplicate) {
      response.status(409).json({ error: 'Ce client est déjà associé à un rapport validé ou actif sur ce produit. Un second paiement est bloqué.' });
      return;
    }

  }

  const beforeStatus = currentReport.status;
  let commissionAmount = currentReport.commissionAmount === null ? null : Number(currentReport.commissionAmount);
  if (status === 'VALIDE' || (status === 'PAYE' && commissionAmount === null)) {
    const settings = await prisma.setting.findMany({
      where: { key: { in: ['report_lead_amount', 'report_sale_amount'] } },
      select: { key: true, value: true },
    });
    const configuredAmounts = Object.fromEntries(settings.map(({ key, value }) => [key, Number(value)]));
    const leadAmount = configuredAmounts.report_lead_amount ?? COMMISSION_CONFIG.LEAD.fallback;
    const saleAmount = configuredAmounts.report_sale_amount ?? COMMISSION_CONFIG.PROVIDED_CONTACT.fallback;
    if (![leadAmount, saleAmount].every((amount) => Number.isSafeInteger(amount) && amount >= 0)) {
      response.status(500).json({ error: 'Un montant de commission configuré est invalide.' });
      return;
    }
    const productCommission = currentReport.product
      ? commissionAmountForReportType(currentReport.reportType, currentReport.product)
      : null;
    commissionAmount = productCommission !== null
      ? safeCommissionNumber(productCommission)
      : currentReport.reportType === 'LEAD'
        ? leadAmount
        : currentReport.reportType === 'PROVIDED_CONTACT'
          ? saleAmount
          : leadAmount + saleAmount;
    if (!Number.isSafeInteger(commissionAmount)) {
      response.status(500).json({ error: 'Le montant de commission calculé dépasse la limite autorisée.' });
      return;
    }
  }

  let report;
  try {
    report = await prisma.$transaction(async (transaction) => {
      const updatedReport = await transaction.report.update({
        where: { id },
        data: {
          status,
          rejectionReason: status === 'REJETE' ? rejectionReason!.trim() : null,
          reviewedAt: status === 'VALIDE' || status === 'REJETE' ? new Date() : currentReport.reviewedAt,
          contractSigned: status === 'VALIDE' ? true : currentReport.contractSigned,
          commissionAmount: status === 'VALIDE' && commissionAmount !== null ? BigInt(commissionAmount) : currentReport.commissionAmount,
        },
      });

      if (status === 'PAYE') {
        if (commissionAmount === null) throw new Error('Montant de commission manquant lors du paiement du rapport.');
        await transaction.transaction.create({
          data: {
            agentId: currentReport.agentId,
            type: 'GAIN_RAPPORT',
            amount: BigInt(commissionAmount),
            reportId: currentReport.id,
            note: `Commission ${COMMISSION_CONFIG[currentReport.reportType].label} : ${commissionAmount.toLocaleString('fr-FR')} Ar.`,
          },
        });
      }

      await transaction.reportStatusHistory.create({
        data: {
          reportId: updatedReport.id,
          fromStatus: beforeStatus,
          toStatus: updatedReport.status,
          changedBy: request.user?.id ?? updatedReport.agentId,
          comment: status === 'VALIDE'
            ? `Rapport validé après confirmation de la signature. Commission à verser : ${commissionAmount?.toLocaleString('fr-FR')} Ar.`
            : status === 'PAYE'
              ? `Commission versée sur le portefeuille : ${commissionAmount?.toLocaleString('fr-FR')} Ar.`
              : status === 'REJETE'
              ? 'Commission refusée.'
              : status === 'A_COMPLETER'
                ? 'Commission bloquée : informations incomplètes.'
                : 'Statut du rapport mis à jour.',
        },
      });

      return updatedReport;
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      response.status(409).json({ error: 'La commission de ce rapport a déjà été accordée.' });
      return;
    }
    throw error;
  }

  const statusLabel = status === 'VALIDE' ? 'validé, en attente de versement' : status === 'PAYE' ? 'payé et crédité sur votre portefeuille' : status === 'REJETE' ? 'rejeté' : 'à compléter';
  await notifyUser(report.agentId, { type: 'REPORT_REVIEWED', title: 'Mise à jour de votre rapport', body: `Le rapport « ${report.companyName} » est ${statusLabel}.`, link: '/reports', actorId: request.user!.id });
  response.json({ data: { ...decryptReportPii(report), commissionAmount: report.commissionAmount === null ? undefined : Number(report.commissionAmount) } });
}

export async function listWithdrawals(_request: Request, response: Response) {
  const withdrawals = await prisma.withdrawal.findMany({ orderBy: { createdAt: 'desc' }, include: { agent: { include: { agentProfile: true } } } });
  response.json({ data: withdrawals.map(({ paymentProofFilename: _filename, ...withdrawal }) => ({ ...withdrawal, amount: withdrawal.amount.toString() })) });
}

export async function getWithdrawalProof(request: Request, response: Response) {
  const id = Number(request.params.id);
  if (!Number.isSafeInteger(id) || id < 1) {
    response.status(400).json({ error: 'Identifiant de retrait invalide.' });
    return;
  }
  const withdrawal = await prisma.withdrawal.findUnique({
    where: { id },
    select: { paymentProofFilename: true, paymentProofMimeType: true },
  });
  if (!withdrawal || !withdrawal.paymentProofFilename || !withdrawal.paymentProofMimeType
    || !['image/png', 'application/pdf'].includes(withdrawal.paymentProofMimeType)
    || !new RegExp(`^withdrawal-${id}-[0-9a-f-]+\\.(?:png|pdf)$`).test(withdrawal.paymentProofFilename)) {
    response.status(404).json({ error: 'Preuve de paiement introuvable.' });
    return;
  }
  const proofPath = join(fileURLToPath(new URL('../../../uploads/withdrawal-proofs/', import.meta.url)), withdrawal.paymentProofFilename);
  let proof: Buffer;
  try {
    proof = await readFile(proofPath);
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
      response.status(404).json({ error: 'Preuve de paiement introuvable.' });
      return;
    }
    throw error;
  }
  response.setHeader('Content-Type', withdrawal.paymentProofMimeType);
  response.setHeader('Content-Disposition', `inline; filename="preuve-retrait-${id}.${withdrawal.paymentProofMimeType === 'application/pdf' ? 'pdf' : 'png'}"`);
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('Cache-Control', 'private, no-store');
  response.send(proof);
}

export async function updateWithdrawal(request: AuthRequest, response: Response) {
  const id = Number(request.params.id);
  const body = request.body as { status?: unknown; paymentReference?: unknown; rejectReason?: unknown };
  const status = body?.status;
  const paymentReference = typeof body?.paymentReference === 'string' ? body.paymentReference.trim() : '';
  const rejectReason = typeof body?.rejectReason === 'string' ? body.rejectReason.trim() : '';
  const proofFile = request.file;
  const proofExtension = proofFile ? getWithdrawalProofExtension(proofFile.buffer, proofFile.mimetype) : null;
  if (!Number.isSafeInteger(id) || id < 1 || (status !== 'APPROUVE' && status !== 'PAYE' && status !== 'REFUSE')
    || (status === 'PAYE' && (paymentReference.length < 5 || paymentReference.length > 100))
    || (status === 'PAYE' && !proofFile)
    || (status === 'PAYE' && !proofExtension)
    || (status !== 'PAYE' && proofFile)
    || (status === 'REFUSE' && (rejectReason.length < 5 || rejectReason.length > 2000))
    || (status !== 'PAYE' && paymentReference)
    || (status !== 'REFUSE' && rejectReason)) {
    response.status(400).json({
      error: status === 'PAYE' && !proofFile
        ? 'Joignez la preuve du paiement au format PNG ou PDF.'
        : status === 'PAYE' && proofFile && !proofExtension
          ? 'Le fichier doit contenir une preuve PNG ou PDF valide.'
          : 'Action, référence, preuve ou motif de retrait invalide.',
    });
    return;
  }
  if ((status === 'APPROUVE' || status === 'PAYE') && !isEmailDeliveryConfigured()) {
    response.status(503).json({ error: 'Le retrait n’a pas été modifié : la configuration email est indisponible.' });
    return;
  }
  const expectedStatuses: Array<'DEMANDE' | 'APPROUVE'> = status === 'APPROUVE' ? ['DEMANDE'] : ['DEMANDE', 'APPROUVE'];
  const proofFilename = proofFile && proofExtension ? `withdrawal-${id}-${randomUUID()}.${proofExtension}` : null;
  const proofDirectory = fileURLToPath(new URL('../../../uploads/withdrawal-proofs/', import.meta.url));
  const proofPath = proofFilename ? join(proofDirectory, proofFilename) : null;
  if (proofFile && proofFilename && proofPath) {
    await mkdir(proofDirectory, { recursive: true });
    await writeFile(proofPath, proofFile.buffer, { flag: 'wx' });
  }
  let withdrawal;
  try {
    withdrawal = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.withdrawal.updateMany({
        where: { id, status: { in: expectedStatuses } },
        data: {
          status,
          paymentReference: status === 'PAYE' ? paymentReference : null,
          paymentProofFilename: proofFilename,
          paymentProofMimeType: proofFile?.mimetype ?? null,
          rejectReason: status === 'REFUSE' ? rejectReason : null,
          decidedBy: request.user!.id,
          decidedAt: new Date(),
        },
      });
      if (updated.count !== 1) return null;
      return transaction.withdrawal.findUnique({
        where: { id },
        include: { agent: { select: { email: true, agentProfile: { select: { firstName: true, lastName: true } } } } },
      });
    });
  } catch (error) {
    if (proofPath) await unlink(proofPath).catch((cleanupError: unknown) => console.error('Unable to remove an unreferenced withdrawal proof:', cleanupError));
    throw error;
  }
  if (!withdrawal) {
    if (proofPath) await unlink(proofPath).catch((cleanupError: unknown) => console.error('Unable to remove an unreferenced withdrawal proof:', cleanupError));
    response.status(409).json({ error: 'Cette demande a déjà été traitée ou son statut a changé. Rechargez la liste.' });
    return;
  }
  const agentName = withdrawal.agent.agentProfile
    ? `${withdrawal.agent.agentProfile.firstName} ${withdrawal.agent.agentProfile.lastName}`
    : withdrawal.agent.email;
  let emailWarning: string | undefined;
  if (status === 'APPROUVE' || status === 'PAYE') {
    try {
      await sendWithdrawalStatusEmail(withdrawal.agent.email, {
        agentName,
        amount: withdrawal.amount,
        operator: withdrawal.operator,
        phoneNumber: withdrawal.phoneNumber,
        status,
        paymentReference: withdrawal.paymentReference,
        ...(status === 'PAYE' && proofFile && proofExtension ? {
          paymentProof: {
            filename: `preuve-retrait-${id}.${proofExtension}`,
            content: proofFile.buffer,
            contentType: proofExtension === 'pdf' ? 'application/pdf' : 'image/png',
          },
        } : {}),
      });
    } catch (error) {
      console.error(`Withdrawal ${status.toLowerCase()} email could not be sent:`, error);
      emailWarning = 'Le statut du retrait a été enregistré, mais l’email de confirmation n’a pas pu être envoyé.';
    }
  }
  const notificationBody = status === 'APPROUVE'
    ? 'Votre retrait est approuvé et son paiement est en cours de traitement.'
    : status === 'PAYE'
      ? emailWarning
        ? 'Votre retrait a été payé. La confirmation email est momentanément indisponible.'
        : 'Votre retrait a été payé. La confirmation a été envoyée par email.'
      : 'Votre demande de retrait a été refusée.';
  await notifyUser(withdrawal.agentId, { type: 'WITHDRAWAL_DECIDED', title: 'Mise à jour de votre retrait', body: notificationBody, link: '/wallet', actorId: request.user!.id });
  const { paymentProofFilename: _filename, ...withdrawalData } = withdrawal;
  response.json({
    data: { ...withdrawalData, amount: withdrawal.amount.toString() },
    ...(emailWarning ? { warning: emailWarning } : {}),
  });
}
