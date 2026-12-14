import { prisma } from '../../lib/prisma.js'

export const COMMUNITY_REACTION_EMOJIS = ['👍', '😂', '😮', '😢', '🙏', '🔥', '🎉', '👏', '💯', '🤔'] as const

export type CommunityReactionEmoji = typeof COMMUNITY_REACTION_EMOJIS[number]
export type ContentReactionTargetType = 'POST' | 'COMMENT' | 'MESSAGE' | 'PRODUCT'
export type ContentReactionSummary = {
  emoji: CommunityReactionEmoji
  count: number
  reactedByMe: boolean
}
export type ContentReactionTarget = { targetType: ContentReactionTargetType; targetId: number }
type ContentReactionRow = ContentReactionTarget & { userId: number; emoji: string }

export function isCommunityReactionEmoji(value: unknown): value is CommunityReactionEmoji {
  return typeof value === 'string' && (COMMUNITY_REACTION_EMOJIS as readonly string[]).includes(value)
}

export function groupContentReactionRows(
  rows: readonly ContentReactionRow[],
  userId: number,
): Map<string, ContentReactionSummary[]> {
  const grouped = new Map<string, Map<CommunityReactionEmoji, { count: number; reactedByMe: boolean }>>()
  for (const row of rows) {
    if (!isCommunityReactionEmoji(row.emoji)) continue
    const targetKey = `${row.targetType}:${row.targetId}`
    const emojiGroups = grouped.get(targetKey) ?? new Map()
    const summary = emojiGroups.get(row.emoji) ?? { count: 0, reactedByMe: false }
    summary.count += 1
    summary.reactedByMe ||= row.userId === userId
    emojiGroups.set(row.emoji, summary)
    grouped.set(targetKey, emojiGroups)
  }
  return new Map([...grouped].map(([targetKey, emojiGroups]) => [
    targetKey,
    [...emojiGroups].map(([emoji, summary]) => ({ emoji, ...summary })).sort((first, second) =>
      COMMUNITY_REACTION_EMOJIS.indexOf(first.emoji) - COMMUNITY_REACTION_EMOJIS.indexOf(second.emoji)
    ),
  ]))
}

export async function getContentReactionSummaries(
  targets: readonly ContentReactionTarget[],
  userId: number,
): Promise<Map<string, ContentReactionSummary[]>> {
  if (targets.length === 0) return new Map()
  const groupedTargetIds = new Map<ContentReactionTargetType, Set<number>>()
  for (const { targetType, targetId } of targets) {
    const targetIds = groupedTargetIds.get(targetType) ?? new Set<number>()
    targetIds.add(targetId)
    groupedTargetIds.set(targetType, targetIds)
  }
  const rows = await prisma.contentReaction.findMany({
    where: {
      OR: [...groupedTargetIds].map(([targetType, targetIds]) => ({
        targetType,
        targetId: { in: [...targetIds] },
      })),
    },
    select: { targetType: true, targetId: true, userId: true, emoji: true },
  })
  return groupContentReactionRows(rows, userId)
}

export function contentReactionTargetKey(target: ContentReactionTarget): string {
  return `${target.targetType}:${target.targetId}`
}

export async function setContentReaction(
  target: ContentReactionTarget,
  userId: number,
  emoji: CommunityReactionEmoji,
): Promise<ContentReactionSummary[]> {
  await prisma.contentReaction.upsert({
    where: {
      targetType_targetId_userId: {
        targetType: target.targetType,
        targetId: target.targetId,
        userId,
      },
    },
    update: { emoji },
    create: { ...target, userId, emoji },
  })
  return getContentReactionSummaries([target], userId).then((groups) => groups.get(contentReactionTargetKey(target)) ?? [])
}

export async function removeContentReaction(
  target: ContentReactionTarget,
  userId: number,
): Promise<ContentReactionSummary[]> {
  await prisma.contentReaction.deleteMany({
    where: { ...target, userId },
  })
  return getContentReactionSummaries([target], userId).then((groups) => groups.get(contentReactionTargetKey(target)) ?? [])
}
