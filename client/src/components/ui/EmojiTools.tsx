import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { SmilePlus } from 'lucide-react'
import api, { type ContentReaction, type ContentReactionEmoji } from '../../api/client'
import { useI18n } from '../../i18n'
import './emoji-tools.css'

const emojis: ContentReactionEmoji[] = ['👍', '😂', '😮', '😢', '🙏', '🔥', '🎉', '👏', '💯', '🤔']

type EmojiPickerProps = {
  label: string
  onSelect: (emoji: ContentReactionEmoji) => void
}

export function EmojiPicker({ label, onSelect }: EmojiPickerProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null)
  const rootRef = useRef<HTMLSpanElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node
        && !rootRef.current?.contains(event.target)
        && !popoverRef.current?.contains(event.target)) setOpen(false)
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        triggerRef.current?.focus()
      }
    }
    document.addEventListener('pointerdown', closeOutside)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOutside)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [open])

  useLayoutEffect(() => {
    if (!open) return
    function updatePosition() {
      const trigger = triggerRef.current?.getBoundingClientRect()
      const popover = popoverRef.current
      if (!trigger || !popover) return
      const { width, height } = popover.getBoundingClientRect()
      const viewportPadding = 12
      const left = Math.max(
        viewportPadding,
        Math.min(trigger.left, window.innerWidth - width - viewportPadding),
      )
      const above = trigger.top - height - 10
      const top = above >= viewportPadding
        ? above
        : Math.min(trigger.bottom + 10, window.innerHeight - height - viewportPadding)
      setPosition({ top: Math.max(viewportPadding, top), left })
    }
    updatePosition()
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)
    return () => {
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open])

  return <span className="emoji-picker" ref={rootRef}>
    <button
      ref={triggerRef}
      type="button"
      className="emoji-picker-trigger"
      aria-label={label}
      aria-expanded={open}
      title={label}
      onClick={() => setOpen((value) => !value)}
    ><SmilePlus size={18} aria-hidden="true" /></button>
    {open && createPortal(
      <div
        ref={popoverRef}
        className="emoji-picker-popover"
        role="group"
        aria-label={t('Choisir un emoji')}
        style={{ top: position?.top ?? -1000, left: position?.left ?? -1000 }}
      >
        {emojis.map((emoji) => <button
          key={emoji}
          type="button"
          aria-label={`${label} ${emoji}`}
          title={emoji}
          onClick={() => { onSelect(emoji); setOpen(false) }}
        >{emoji}</button>)}
      </div>,
      document.body,
    )}
  </span>
}

type ContentReactionBarProps = {
  targetType: 'POST' | 'COMMENT' | 'MESSAGE' | 'PRODUCT'
  targetId: number
  conversationId?: number
  reactions: ContentReaction[]
  onChange: (reactions: ContentReaction[]) => void
  onError: (message: string) => void
  disabled?: boolean
}

export function ContentReactionBar({
  targetType,
  targetId,
  conversationId,
  reactions,
  onChange,
  onError,
  disabled = false,
}: ContentReactionBarProps) {
  const { t } = useI18n()
  const [saving, setSaving] = useState(false)

  async function selectReaction(emoji: ContentReactionEmoji) {
    if (saving || disabled) return
    const selected = reactions.find((reaction) => reaction.reactedByMe)?.emoji
    const nextEmoji = selected === emoji ? null : emoji
    setSaving(true)
    try {
      let updated: ContentReaction[]
      if (targetType === 'MESSAGE') {
        if (conversationId === undefined) {
          onError(t('Conversation introuvable.'))
          return
        }
        updated = await api.setCommunityChatMessageReaction(conversationId, targetId, nextEmoji)
      } else if (targetType === 'PRODUCT') {
        updated = await api.setProductReaction(targetId, nextEmoji)
      } else {
        updated = await api.setCommunityReaction(targetType, targetId, nextEmoji)
      }
      onChange(updated)
    } catch (caught) {
      onError(caught instanceof Error ? caught.message : t('Impossible de modifier la réaction.'))
    } finally {
      setSaving(false)
    }
  }

  return <div className="content-reaction-bar">
    {reactions.map((reaction) => <button
      key={reaction.emoji}
      type="button"
      className={`content-reaction${reaction.reactedByMe ? ' is-selected' : ''}`}
      aria-pressed={reaction.reactedByMe}
      title={t(reaction.reactedByMe ? 'Retirer votre réaction' : 'Réagir avec cet emoji')}
      disabled={saving || disabled}
      onClick={() => void selectReaction(reaction.emoji)}
    ><span>{reaction.emoji}</span><small>{reaction.count}</small></button>)}
    <EmojiPicker label={t('Ajouter une réaction')} onSelect={(emoji) => void selectReaction(emoji)} />
  </div>
}
