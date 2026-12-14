import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import {
  ArrowRight,
  Clock3,
  Eye,
  EyeOff,
  Flag,
  Heart,
  ImagePlus,
  Inbox,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Save,
  Send,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react'
import api, { type CollaborationPendingAccessRequest, type CommunityAuthor, type CommunityFeed, type CommunityPost, type ContentReaction } from '../api/client'
import { CommunityOfficialBadge } from '../components/ui/CommunityOfficialBadge'
import { SubscriberBadge } from '../components/ui/SubscriberBadge'
import { AgentPresenceDot } from '../components/ui/AgentPresence'
import { ContentReactionBar, EmojiPicker } from '../components/ui/EmojiTools'
import { CommunityPostGallery } from '../components/CommunityPostGallery'
import { AdvertisementSidebar } from '../components/ads/AdvertisementSidebar'
import { useI18n } from '../i18n'
import { formatAntananarivoDate } from '../utils/collaboration-ui'

type FeedFilter = 'ALL' | 'DISCUSSIONS' | 'OFFERS'
type ReportTarget = { targetType: 'POST' | 'COMMENT'; targetId: number }

function authorName(author: CommunityAuthor) {
  if (author.role === 'ADMIN' || author.role === 'SUPER_ADMIN') return 'TY SY NDAY'
  const profile = author.agentProfile
  return profile ? `${profile.firstName} ${profile.lastName}` : `Agent #${author.id}`
}

function avatarText(author: CommunityAuthor) {
  return authorName(author).split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase()
}

function CommunityAvatar({ author, className }: { author: CommunityAuthor; className: string }) {
  return (
    <span className={className} aria-hidden="true">
      {author.agentProfile?.imageUrl
        ? <img src={author.agentProfile.imageUrl} alt="" loading="lazy" />
        : avatarText(author)}
      {author.role === 'AGENT' && <AgentPresenceDot userId={author.id} lastActiveAt={author.lastActiveAt} />}
    </span>
  )
}

function categoryLabel(category?: CommunityPost['category']) {
  const value = category?.name ?? 'Discussion'
  return value.charAt(0).toUpperCase() + value.slice(1)
}

function commentKey(postId: number, parentCommentId: number | null) {
  return `${postId}:${parentCommentId ?? 'post'}`
}

function safeComments(comments?: CommunityPost['comments']) {
  return Array.isArray(comments) ? comments : []
}

function normalizeSearchText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr')
}

type CommunitySearchData = { query: string; posts: CommunityPost[]; hasMore: boolean; error?: string }

export default function CommunityPage({ onOpenChat, onOpenAccessRequests, focusPostId, currentUserId }: { onOpenChat: (agentId?: number) => void; onOpenAccessRequests: () => void; focusPostId?: number; currentUserId: number }) {
  const { t, language } = useI18n()
  const [feed, setFeed] = useState<CommunityFeed>({ posts: [], offers: [] })
  const [accessRequests, setAccessRequests] = useState<CollaborationPendingAccessRequest[]>([])
  const [accessRequestsLoading, setAccessRequestsLoading] = useState(true)
  const [accessRequestsRefreshing, setAccessRequestsRefreshing] = useState(false)
  const [accessRequestsError, setAccessRequestsError] = useState('')
  const accessRequestsMounted = useRef(false)
  const accessRequestsRequestInFlight = useRef(false)
  const [filter, setFilter] = useState<FeedFilter>('ALL')
  const [communitySearch, setCommunitySearch] = useState('')
  const [communitySearchData, setCommunitySearchData] = useState<CommunitySearchData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [composer, setComposer] = useState(false)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [media, setMedia] = useState<File | null>(null)
  const [mediaPreview, setMediaPreview] = useState('')
  const [mediaError, setMediaError] = useState('')
  const mediaInput = useRef<HTMLInputElement>(null)
  const mediaPreviewUrl = useRef<string | null>(null)
  const [category, setCategory] = useState<'Discussion' | 'Question' | 'Astuce'>('Discussion')
  const [saving, setSaving] = useState(false)
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({})
  const [expandedCommentPosts, setExpandedCommentPosts] = useState<Set<number>>(() => new Set())
  const [pendingCommentIds, setPendingCommentIds] = useState<Set<string>>(() => new Set())
  const [replyingTo, setReplyingTo] = useState<{ postId: number; commentId: number } | null>(null)
  const [pendingLikeIds, setPendingLikeIds] = useState<Set<number>>(() => new Set())
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null)
  const [reportReason, setReportReason] = useState('')
  const [editingPostId, setEditingPostId] = useState<number | null>(null)
  const [editPostTitle, setEditPostTitle] = useState('')
  const [editPostContent, setEditPostContent] = useState('')
  const [editPostCategory, setEditPostCategory] = useState<'Discussion' | 'Question' | 'Astuce'>('Discussion')
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null)
  const [editCommentContent, setEditCommentContent] = useState('')
  const [savingContentId, setSavingContentId] = useState<string | null>(null)
  const [openActionsMenu, setOpenActionsMenu] = useState<string | null>(null)

  const loadAccessRequests = useCallback(async () => {
    if (accessRequestsRequestInFlight.current) return
    accessRequestsRequestInFlight.current = true
    try {
      const requests = await api.collaborationPendingAccessRequests()
      if (accessRequestsMounted.current) {
        setAccessRequests(requests)
        setAccessRequestsError('')
      }
    } catch (caught) {
      if (accessRequestsMounted.current) {
        setAccessRequestsError(caught instanceof Error ? caught.message : t('Impossible de charger les demandes.'))
      }
    } finally {
      accessRequestsRequestInFlight.current = false
      if (accessRequestsMounted.current) {
        setAccessRequestsLoading(false)
        setAccessRequestsRefreshing(false)
      }
    }
  }, [t])
  const refreshAccessRequests = useCallback(() => {
    if (accessRequestsRequestInFlight.current) return
    setAccessRequestsRefreshing(true)
    void loadAccessRequests()
  }, [loadAccessRequests])

  useEffect(() => () => {
    if (mediaPreviewUrl.current) URL.revokeObjectURL(mediaPreviewUrl.current)
  }, [])

  useEffect(() => {
    let active = true
    accessRequestsMounted.current = true
    accessRequestsRequestInFlight.current = true
    api.collaborationPendingAccessRequests()
      .then((requests) => {
        if (!active) return
        setAccessRequests(requests)
        setAccessRequestsError('')
      })
      .catch((caught) => {
        if (active) {
          setAccessRequestsError(caught instanceof Error ? caught.message : t('Impossible de charger les demandes.'))
        }
      })
      .finally(() => {
        accessRequestsRequestInFlight.current = false
        if (active) {
          setAccessRequestsLoading(false)
          setAccessRequestsRefreshing(false)
        }
      })
    const refresh = () => { void loadAccessRequests() }
    const interval = window.setInterval(refresh, 60_000)
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      accessRequestsMounted.current = false
      window.clearInterval(interval)
      window.removeEventListener('focus', refresh)
    }
  }, [loadAccessRequests, t])

  useEffect(() => {
    if (!openActionsMenu) return
    function closeOnOutsideClick(event: PointerEvent) {
      if (event.target instanceof Element && !event.target.closest('.community-actions-menu')) setOpenActionsMenu(null)
    }
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpenActionsMenu(null)
    }
    document.addEventListener('pointerdown', closeOnOutsideClick)
    document.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      document.removeEventListener('keydown', closeOnEscape)
    }
  }, [openActionsMenu])

  useEffect(() => {
    let active = true
    api.communityFeed()
      .then((data) => {
        if (!active) return
        setFeed({
          posts: (data.posts ?? []).map((post) => ({
            ...post,
            comments: safeComments(post.comments),
            category: post.category ?? { name: 'Discussion' },
            likesCount: post.likesCount ?? 0,
            likedByMe: Boolean(post.likedByMe),
          })),
          offers: Array.isArray(data.offers) ? data.offers : [],
        })
      })
      .catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : 'Impossible de charger le forum.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const normalizedSearch = communitySearch.trim()
  useEffect(() => {
    if (normalizedSearch.length < 2 || filter === 'OFFERS') return
    let active = true
    const timer = window.setTimeout(() => {
      api.searchCommunityPosts(normalizedSearch)
        .then((result) => {
          if (active) setCommunitySearchData({ query: normalizedSearch, ...result })
        })
        .catch((caught) => {
          if (active) setCommunitySearchData({
            query: normalizedSearch,
            posts: [],
            hasMore: false,
            error: caught instanceof Error ? caught.message : 'Recherche impossible.',
          })
        })
    }, 280)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [normalizedSearch, filter])

  useEffect(() => {
    if (loading || !focusPostId) return
    document.getElementById(`community-post-${focusPostId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [focusPostId, loading, feed.posts])

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      const post = await api.createCommunityPost({ title, content, category }, media)
      setFeed((current) => ({ ...current, posts: [post, ...current.posts] }))
      setTitle('')
      setContent('')
      setSelectedMedia(null)
      setMediaError('')
      setComposer(false)
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Impossible de publier le message.') }
    finally { setSaving(false) }
  }

  function selectMedia(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    const isImage = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
    const isVideo = ['video/mp4', 'video/webm'].includes(file.type)
    if (!isImage && !isVideo) {
      setSelectedMedia(null)
      setMediaError('Choisissez une image JPEG, PNG, WebP ou une vidéo MP4/WebM.')
      return
    }
    if (isImage && file.size > 5 * 1024 * 1024) {
      setSelectedMedia(null)
      setMediaError('Une image ne doit pas dépasser 5 Mo.')
      return
    }
    if (isVideo && file.size > 50 * 1024 * 1024) {
      setSelectedMedia(null)
      setMediaError('Une vidéo ne doit pas dépasser 50 Mo.')
      return
    }
    setMediaError('')
    setSelectedMedia(file)
  }

  function setSelectedMedia(file: File | null) {
    if (mediaPreviewUrl.current) URL.revokeObjectURL(mediaPreviewUrl.current)
    mediaPreviewUrl.current = file ? URL.createObjectURL(file) : null
    setMediaPreview(mediaPreviewUrl.current ?? '')
    setMedia(file)
  }

  function togglePostComments(postId: number) {
    const opening = !expandedCommentPosts.has(postId)
    setExpandedCommentPosts((current) => {
      const next = new Set(current)
      if (next.has(postId)) next.delete(postId)
      else next.add(postId)
      return next
    })
    if (opening) {
      requestAnimationFrame(() => document.getElementById(`community-comment-input-${postId}`)?.focus())
    }
  }

  async function comment(postId: number, parentCommentId: number | null = null) {
    const key = commentKey(postId, parentCommentId)
    const text = commentDrafts[key]?.trim()
    if (!text || pendingCommentIds.has(key)) return
    setPendingCommentIds((current) => new Set(current).add(key))
    setError('')
    try {
      const newComment = await api.createCommunityComment(postId, text, parentCommentId)
      setFeed((current) => ({ ...current, posts: current.posts.map((post) => post.id === postId ? { ...post, comments: [...post.comments, newComment] } : post) }))
      setCommentDrafts((current) => ({ ...current, [key]: '' }))
      if (parentCommentId !== null) setReplyingTo(null)
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Impossible d’ajouter le commentaire.') }
    finally { setPendingCommentIds((current) => { const next = new Set(current); next.delete(key); return next }) }
  }

  function updateReactionSummaries(postId: number, targetType: 'POST' | 'COMMENT', targetId: number, reactions: ContentReaction[]) {
    const updatePosts = (posts: CommunityPost[]) => posts.map((post) => {
      if (post.id !== postId) return post
      return targetType === 'POST'
        ? { ...post, reactions }
        : { ...post, comments: post.comments.map((item) => item.id === targetId ? { ...item, reactions } : item) }
    })
    setFeed((current) => ({ ...current, posts: updatePosts(current.posts) }))
    setCommunitySearchData((current) => current ? { ...current, posts: updatePosts(current.posts) } : current)
  }

  function appendCommentEmoji(key: string, emoji: string) {
    setCommentDrafts((current) => ({ ...current, [key]: `${current[key] ?? ''}${emoji}` }))
  }

  function startPostEdit(post: CommunityPost) {
    setEditingPostId(post.id)
    setEditPostTitle(post.title)
    setEditPostContent(post.content)
    setEditPostCategory(post.category.name as 'Discussion' | 'Question' | 'Astuce')
  }

  async function savePostEdit(event: FormEvent<HTMLFormElement>, postId: number) {
    event.preventDefault()
    setSavingContentId(`post:${postId}`)
    setError('')
    try {
      const updated = await api.updateCommunityPost(postId, { title: editPostTitle, content: editPostContent, category: editPostCategory })
      setFeed((current) => ({ ...current, posts: current.posts.map((post) => post.id === postId ? { ...post, ...updated } : post) }))
      setEditingPostId(null)
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Impossible de modifier la publication.') }
    finally { setSavingContentId(null) }
  }

  async function togglePostHidden(post: CommunityPost) {
    setSavingContentId(`post:${post.id}`)
    setError('')
    try {
      await api.setCommunityPostHidden(post.id, !post.isAuthorHidden)
      setFeed((current) => ({ ...current, posts: current.posts.map((item) => item.id === post.id ? { ...item, isAuthorHidden: !post.isAuthorHidden } : item) }))
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Impossible de modifier la visibilité de la publication.') }
    finally { setSavingContentId(null) }
  }

  async function deletePost(post: CommunityPost) {
    if (!window.confirm(t('Supprimer définitivement cette publication et ses commentaires ?'))) return
    setSavingContentId(`post:${post.id}`)
    setError('')
    try {
      await api.deleteCommunityPost(post.id)
      setFeed((current) => ({ ...current, posts: current.posts.filter((item) => item.id !== post.id) }))
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Impossible de supprimer la publication.') }
    finally { setSavingContentId(null) }
  }

  async function saveCommentEdit(event: FormEvent<HTMLFormElement>, postId: number, commentId: number) {
    event.preventDefault()
    setSavingContentId(`comment:${commentId}`)
    setError('')
    try {
      const updated = await api.updateCommunityComment(commentId, editCommentContent)
      setFeed((current) => ({ ...current, posts: current.posts.map((post) => post.id === postId ? { ...post, comments: post.comments.map((item) => item.id === commentId ? { ...item, content: updated.content } : item) } : post) }))
      setEditingCommentId(null)
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Impossible de modifier le commentaire.') }
    finally { setSavingContentId(null) }
  }

  async function toggleCommentHidden(postId: number, item: CommunityPost['comments'][number]) {
    setSavingContentId(`comment:${item.id}`)
    setError('')
    try {
      await api.setCommunityCommentHidden(item.id, !item.isAuthorHidden)
      setFeed((current) => ({ ...current, posts: current.posts.map((post) => post.id === postId ? { ...post, comments: post.comments.map((comment) => comment.id === item.id ? { ...comment, isAuthorHidden: !item.isAuthorHidden } : comment) } : post) }))
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Impossible de modifier la visibilité du commentaire.') }
    finally { setSavingContentId(null) }
  }

  async function deleteComment(postId: number, item: CommunityPost['comments'][number]) {
    if (!window.confirm(t(item.parentCommentId === null ? 'Supprimer ce commentaire et ses réponses ?' : 'Supprimer définitivement ce commentaire ?'))) return
    setSavingContentId(`comment:${item.id}`)
    setError('')
    try {
      await api.deleteCommunityComment(item.id)
      setFeed((current) => ({ ...current, posts: current.posts.map((post) => post.id === postId ? { ...post, comments: post.comments.filter((comment) => comment.id !== item.id && (item.parentCommentId !== null || comment.parentCommentId !== item.id)) } : post) }))
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Impossible de supprimer le commentaire.') }
    finally { setSavingContentId(null) }
  }

  async function toggleLike(post: CommunityPost) {
    if (pendingLikeIds.has(post.id)) return
    setPendingLikeIds((current) => new Set(current).add(post.id))
    setError('')
    try {
      const reaction = await api.setCommunityLike(post.id, !post.likedByMe)
      setFeed((current) => ({
        ...current,
        posts: current.posts.map((item) => item.id === post.id ? {
          ...item,
          comments: safeComments(item.comments),
          category: item.category ?? { name: 'Discussion' },
          likedByMe: reaction.liked,
          likesCount: reaction.likesCount,
        } : { ...item, comments: safeComments(item.comments), category: item.category ?? { name: 'Discussion' } }),
      }))
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Impossible de modifier la réaction.') }
    finally { setPendingLikeIds((current) => { const next = new Set(current); next.delete(post.id); return next }) }
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!reportTarget) return
    setSaving(true)
    setError('')
    try {
      await api.reportCommunityContent({ ...reportTarget, reason: reportReason })
      setReportTarget(null)
      setReportReason('')
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'Impossible de signaler le contenu.') }
    finally { setSaving(false) }
  }

  async function loadMoreCommunityResults() {
    if (!communitySearchData?.hasMore || communitySearchData.query !== normalizedSearch) return
    try {
      const result = await api.searchCommunityPosts(normalizedSearch, communitySearchData.posts.length)
      setCommunitySearchData((current) => current?.query === normalizedSearch
        ? { query: normalizedSearch, posts: [...current.posts, ...result.posts], hasMore: result.hasMore }
        : current)
    } catch (caught) {
      setCommunitySearchData((current) => current?.query === normalizedSearch
        ? { ...current, error: caught instanceof Error ? caught.message : 'Impossible de charger plus de résultats.' }
        : current)
    }
  }

  const showPosts = filter !== 'OFFERS'
  const showOffers = filter !== 'DISCUSSIONS'
  const remoteSearchActive = normalizedSearch.length >= 2 && filter !== 'OFFERS'
  const searchIsPending = remoteSearchActive && communitySearchData?.query !== normalizedSearch
  const locallyMatchesPost = (post: CommunityPost) => {
    const query = normalizeSearchText(normalizedSearch)
    const searchable = normalizeSearchText([
      post.title,
      post.content,
      post.category.name,
      authorName(post.author),
      ...safeComments(post.comments).flatMap((comment) => [comment.content, authorName(comment.author)]),
    ].join(' '))
    return query.split(/\s+/).filter(Boolean).every((term) => searchable.includes(term))
  }
  const visiblePosts = remoteSearchActive
    ? communitySearchData?.query === normalizedSearch ? communitySearchData.posts : []
    : normalizedSearch
      ? feed.posts.filter(locallyMatchesPost)
      : feed.posts
  const normalizedOfferSearch = normalizeSearchText(normalizedSearch)
  const visibleOffers = normalizedSearch
    ? feed.offers.filter((offer) => {
      const searchable = normalizeSearchText([offer.title, offer.description, offer.targetAudience, offer.salesPitch].join(' '))
      return normalizedOfferSearch.split(/\s+/).filter(Boolean).every((term) => searchable.includes(term))
    })
    : feed.offers

  return <>
    <section className="community-hero">
      <div className="community-hero-visual" aria-hidden="true"><img src="/community-hero.png" alt="" fetchPriority="high" /></div>
      <div className="community-hero-copy"><span className="community-hero-kicker">{t('COMMUNAUTÉ TY SY NDAY')}</span><h1>{t('Échangez avec les autres agents')}</h1><p>{t('Posez vos questions et partagez vos conseils avec le réseau.')}</p><button type="button" className="community-hero-button" onClick={() => onOpenChat()}><MessageCircle size={17} aria-hidden="true" /> {t('Écrire à un agent')} <ArrowRight size={16} aria-hidden="true" /></button></div>
      <div className="community-hero-stats"><span><strong>{feed.posts.length}</strong> {t('échanges')}</span><i /> <span><strong>{feed.offers.length}</strong> {t('offres actives')}</span></div>
    </section>
    <div className="community-body-layout">
      <div className="community-feed-column">
    <div className="community-search-panel">
      <Search size={19} aria-hidden="true" />
      <input
        type="search"
        value={communitySearch}
        onChange={(event) => setCommunitySearch(event.target.value)}
        placeholder={t('Rechercher dans la communauté…')}
        aria-label={t('Rechercher dans toute la communauté')}
      />
      {communitySearch && <button type="button" onClick={() => setCommunitySearch('')} aria-label={t('Effacer la recherche')}><X size={17} /></button>}
    </div>
    <div className="community-toolbar" role="tablist" aria-label={t('Filtrer le forum')}>
      <button type="button" className={filter === 'ALL' ? 'community-filter active' : 'community-filter'} onClick={() => setFilter('ALL')}>{t('Tout le forum')}</button>
      <button type="button" className={filter === 'DISCUSSIONS' ? 'community-filter active' : 'community-filter'} onClick={() => setFilter('DISCUSSIONS')}>{t('Discussions')}</button>
      <button type="button" className={filter === 'OFFERS' ? 'community-filter active' : 'community-filter'} onClick={() => setFilter('OFFERS')}>{t('Offres catalogue')} <span>{feed.offers.length}</span></button>
      <button type="button" className="community-chat-shortcut" onClick={() => onOpenChat()}><MessageCircle size={16} aria-hidden="true" /> {t('Messages privés')} <ArrowRight size={15} aria-hidden="true" /></button>
    </div>
    {communitySearchData?.query === normalizedSearch && communitySearchData.error && <p className="form-error community-error" role="alert">{t(communitySearchData.error)}</p>}
    {error && <p className="form-error community-error" role="alert">{t(error)}</p>}
    {showPosts && <section className="community-discussions">
      <div className="community-section-heading"><div><span className="section-kicker">{t('LE FIL DES AGENTS')}</span><h2>{t('Discussions récentes')}</h2></div><button type="button" className="outline-button community-create-button" onClick={() => setComposer(true)}><Plus size={17} aria-hidden="true" /> {t('Créer une publication')}</button></div>
      <button type="button" className="community-create-prompt" onClick={() => setComposer(true)}><span className="community-prompt-avatar"><Sparkles size={18} aria-hidden="true" /></span><span><strong>{t('Une question ou une idée à partager ?')}</strong><small>{t('Publiez une pensée pour lancer l’échange')}</small></span><b>{t('Créer un post')} <ArrowRight size={15} aria-hidden="true" /></b></button>
      {loading ? <section className="panel empty-state">{t('Chargement du forum...')}</section> : searchIsPending ? <section className="panel empty-state" role="status">{t('Recherche dans la communauté…')}</section> : visiblePosts.length === 0 ? <div className="panel empty-state">{t(normalizedSearch ? 'Aucun résultat dans les publications. Essayez un autre mot-clé.' : 'Pas encore de discussion. Lancez le premier échange entre agents.')}</div> : <div className="community-post-list">{visiblePosts.map((post) => {
        const comments = safeComments(post.comments)
        const rootComments = comments.filter((item) => item.parentCommentId === null)
        const isOwnPost = post.author.id === currentUserId
        const postBusy = savingContentId === `post:${post.id}`
        const isAdminPost = post.author.role === 'ADMIN' || post.author.role === 'SUPER_ADMIN'
        return <article id={`community-post-${post.id}`} className={`panel community-post${post.isAuthorHidden ? ' author-hidden' : ''}${isAdminPost ? ' community-admin-post' : ''}`} key={post.id}>
          <header className={`community-post-header${post.author.role === 'ADMIN' || post.author.role === 'SUPER_ADMIN' ? ' community-admin-post' : ''}`}><div className="post-meta"><CommunityAvatar author={post.author} className="avatar small community-person-avatar" /><span><strong>{authorName(post.author)}{(post.author.role === 'ADMIN' || post.author.role === 'SUPER_ADMIN') && <CommunityOfficialBadge />}{post.author.isSubscriber && <SubscriberBadge />}</strong><small><span className="community-category">{t(categoryLabel(post.category))}</span> <i>·</i> {new Date(post.createdAt).toLocaleString(language === 'en' ? 'en-US' : 'fr-FR')}</small></span></div>
            <div className="community-actions-menu">
              <button type="button" className="community-actions-trigger" aria-label={t('Plus d’options pour la publication')} aria-haspopup="menu" aria-expanded={openActionsMenu === `post-${post.id}`} onClick={() => setOpenActionsMenu((current) => current === `post-${post.id}` ? null : `post-${post.id}`)}>
                <MoreHorizontal size={20} aria-hidden="true" />
              </button>
              {openActionsMenu === `post-${post.id}` && <div className="community-actions-dropdown" role="menu">
                {isOwnPost ? <>
                  <button type="button" role="menuitem" onClick={() => { setOpenActionsMenu(null); if (editingPostId === post.id) setEditingPostId(null); else startPostEdit(post) }} disabled={postBusy}><Pencil size={15} aria-hidden="true" /> {t('Modifier')}</button>
                  <button type="button" role="menuitem" onClick={() => { setOpenActionsMenu(null); void togglePostHidden(post) }} disabled={postBusy}>{post.isAuthorHidden ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />}{t(post.isAuthorHidden ? 'Réafficher' : 'Masquer')}</button>
                  <button type="button" role="menuitem" className="danger" onClick={() => { setOpenActionsMenu(null); void deletePost(post) }} disabled={postBusy}><Trash2 size={15} aria-hidden="true" /> {t('Supprimer')}</button>
                </> : <button type="button" role="menuitem" onClick={() => { setOpenActionsMenu(null); setReportTarget({ targetType: 'POST', targetId: post.id }) }}><Flag size={15} aria-hidden="true" /> {t('Signaler')}</button>}
              </div>}
            </div>
          </header>
          {post.isAuthorHidden && <p className="community-hidden-notice"><EyeOff size={14} /> {t('Publication masquée pour les autres agents. Vous seul pouvez la voir.')}</p>}
          {editingPostId === post.id ? <form className="community-inline-edit" onSubmit={(event) => void savePostEdit(event, post.id)}>
            <label>{t('Titre')}<input required minLength={3} maxLength={200} value={editPostTitle} onChange={(event) => setEditPostTitle(event.target.value)} /><EmojiPicker label={t('Ajouter un emoji')} onSelect={(emoji) => setEditPostTitle((current) => `${current}${emoji}`)} /></label>
            <label>{t('Contenu')}<textarea required maxLength={3000} value={editPostContent} onChange={(event) => setEditPostContent(event.target.value)} /><EmojiPicker label={t('Ajouter un emoji')} onSelect={(emoji) => setEditPostContent((current) => `${current}${emoji}`)} /></label>
            <label>{t('Catégorie')}<select value={editPostCategory} onChange={(event) => setEditPostCategory(event.target.value as typeof editPostCategory)}><option value="Discussion">{t('Discussion')}</option><option value="Question">{t('Question')}</option><option value="Astuce">{t('Astuce')}</option></select></label>
            <div className="community-inline-edit-actions"><button type="submit" className="outline-button compact" disabled={postBusy || !editPostTitle.trim() || !editPostContent.trim()}><Save size={14} /> {postBusy ? t('Enregistrement…') : t('Enregistrer')}</button><button type="button" className="outline-button compact" onClick={() => setEditingPostId(null)}>{t('Annuler')}</button></div>
          </form> : <><h3>{post.title}</h3><p className="community-post-content">{post.content}</p></>}
          <CommunityPostGallery media={post.media} imageUrl={post.imageUrl} title={post.title} />
          <ContentReactionBar
            targetType="POST"
            targetId={post.id}
            reactions={post.reactions ?? []}
            disabled={post.isAuthorHidden}
            onChange={(reactions) => updateReactionSummaries(post.id, 'POST', post.id, reactions)}
            onError={setError}
          />
          <div className="community-post-summary"><span><Heart size={14} aria-hidden="true" /> {post.likesCount ?? 0} {t((post.likesCount ?? 0) === 1 ? 'réaction' : 'réactions')}</span><span>{comments.length} {t(comments.length === 1 ? 'commentaire' : 'commentaires')}</span></div>
          <div className="community-post-actions"><button type="button" className={post.likedByMe ? 'like-button liked' : 'like-button'} onClick={() => void toggleLike(post)} aria-pressed={post.likedByMe} disabled={post.isAuthorHidden || pendingLikeIds.has(post.id)}><Heart size={17} fill={post.likedByMe ? 'currentColor' : 'none'} aria-hidden="true" /> {t('J’aime')}</button><button type="button" className="like-button" onClick={() => togglePostComments(post.id)} aria-expanded={expandedCommentPosts.has(post.id)} aria-controls={`community-comments-${post.id}`} disabled={post.isAuthorHidden}><MessageCircle size={17} aria-hidden="true" /> {t(expandedCommentPosts.has(post.id) ? 'Masquer les commentaires' : 'Commenter')}</button>{!isOwnPost && (post.author.role === undefined || post.author.role === 'AGENT') && <button type="button" className="like-button" onClick={() => onOpenChat(post.author.id)}><Send size={17} aria-hidden="true" /> {t('Message')}</button>}</div>
          <div id={`community-comments-${post.id}`} className="community-comments" aria-live="polite" hidden={!expandedCommentPosts.has(post.id)}>
            {comments.length === 0 && <p className="community-comments-empty">{t('Aucun commentaire pour le moment.')}</p>}
            {rootComments.map((item) => {
              const replies = comments.filter((reply) => reply.parentCommentId === item.id)
              const replyKey = commentKey(post.id, item.id)
              return <div className="community-comment-thread" key={item.id}>
                <div className={`community-comment${item.isAuthorHidden ? ' author-hidden' : ''}`}><CommunityAvatar author={item.author} className="community-comment-avatar community-person-avatar" />{editingCommentId === item.id ? <form className="community-inline-edit comment-edit" onSubmit={(event) => void saveCommentEdit(event, post.id, item.id)}><textarea required maxLength={2000} value={editCommentContent} onChange={(event) => setEditCommentContent(event.target.value)} /><EmojiPicker label={t('Ajouter un emoji')} onSelect={(emoji) => setEditCommentContent((current) => `${current}${emoji}`)} /><div className="community-inline-edit-actions"><button type="submit" className="outline-button compact" disabled={savingContentId === `comment:${item.id}` || !editCommentContent.trim()}><Save size={13} /> {t('Enregistrer')}</button><button type="button" className="outline-button compact" onClick={() => setEditingCommentId(null)}>{t('Annuler')}</button></div></form> : <p><strong>{authorName(item.author)}{(item.author.role === 'ADMIN' || item.author.role === 'SUPER_ADMIN') && <CommunityOfficialBadge />}{item.author.isSubscriber && <SubscriberBadge />}</strong><span>{item.content}</span>{item.isAuthorHidden && <small className="community-hidden-label">{t('Masqué par vous')}</small>}</p>}
                  <div className="community-actions-menu">
                    <button type="button" className="community-actions-trigger community-comment-actions-trigger" aria-label={t('Plus d’options pour le commentaire')} aria-haspopup="menu" aria-expanded={openActionsMenu === `comment-${item.id}`} onClick={() => setOpenActionsMenu((current) => current === `comment-${item.id}` ? null : `comment-${item.id}`)}><MoreHorizontal size={18} aria-hidden="true" /></button>
                    {openActionsMenu === `comment-${item.id}` && <div className="community-actions-dropdown" role="menu">
                      {item.author.id === currentUserId ? <>
                        <button type="button" role="menuitem" onClick={() => { setOpenActionsMenu(null); setEditingCommentId(item.id); setEditCommentContent(item.content) }} disabled={savingContentId === `comment:${item.id}`}><Pencil size={15} aria-hidden="true" /> {t('Modifier')}</button>
                        <button type="button" role="menuitem" onClick={() => { setOpenActionsMenu(null); void toggleCommentHidden(post.id, item) }} disabled={savingContentId === `comment:${item.id}`}>{item.isAuthorHidden ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />}{t(item.isAuthorHidden ? 'Réafficher' : 'Masquer')}</button>
                        <button type="button" role="menuitem" className="danger" onClick={() => { setOpenActionsMenu(null); void deleteComment(post.id, item) }} disabled={savingContentId === `comment:${item.id}`}><Trash2 size={15} aria-hidden="true" /> {t('Supprimer')}</button>
                      </> : <button type="button" role="menuitem" onClick={() => { setOpenActionsMenu(null); setReportTarget({ targetType: 'COMMENT', targetId: item.id }) }}><Flag size={15} aria-hidden="true" /> {t('Signaler')}</button>}
                    </div>}
                  </div>
                </div>
                <div className="community-comment-reactions"><ContentReactionBar targetType="COMMENT" targetId={item.id} reactions={item.reactions ?? []} disabled={item.isAuthorHidden || post.isAuthorHidden} onChange={(reactions) => updateReactionSummaries(post.id, 'COMMENT', item.id, reactions)} onError={setError} /></div>
                <div className="community-comment-links">{!post.isAuthorHidden && !item.isAuthorHidden && <button type="button" onClick={() => setReplyingTo((current) => current?.commentId === item.id ? null : { postId: post.id, commentId: item.id })}>{t('Répondre')}</button>}<small>{new Date(item.createdAt).toLocaleString(language === 'en' ? 'en-US' : 'fr-FR')}</small></div>
                {replies.map((reply) => <div className="community-comment-thread community-reply-thread" key={reply.id}>
                  <div className={`community-comment community-comment-reply${reply.isAuthorHidden ? ' author-hidden' : ''}`}><CommunityAvatar author={reply.author} className="community-comment-avatar community-person-avatar" />{editingCommentId === reply.id ? <form className="community-inline-edit comment-edit" onSubmit={(event) => void saveCommentEdit(event, post.id, reply.id)}><textarea required maxLength={2000} value={editCommentContent} onChange={(event) => setEditCommentContent(event.target.value)} /><EmojiPicker label={t('Ajouter un emoji')} onSelect={(emoji) => setEditCommentContent((current) => `${current}${emoji}`)} /><div className="community-inline-edit-actions"><button type="submit" className="outline-button compact" disabled={savingContentId === `comment:${reply.id}` || !editCommentContent.trim()}><Save size={13} /> {t('Enregistrer')}</button><button type="button" className="outline-button compact" onClick={() => setEditingCommentId(null)}>{t('Annuler')}</button></div></form> : <p><strong>{authorName(reply.author)}{(reply.author.role === 'ADMIN' || reply.author.role === 'SUPER_ADMIN') && <CommunityOfficialBadge />}{reply.author.isSubscriber && <SubscriberBadge />}</strong><span>{reply.content}</span>{reply.isAuthorHidden && <small className="community-hidden-label">{t('Masqué par vous')}</small>}</p>}
                  <div className="community-actions-menu">
                    <button type="button" className="community-actions-trigger community-comment-actions-trigger" aria-label={t('Plus d’options pour la réponse')} aria-haspopup="menu" aria-expanded={openActionsMenu === `comment-${reply.id}`} onClick={() => setOpenActionsMenu((current) => current === `comment-${reply.id}` ? null : `comment-${reply.id}`)}><MoreHorizontal size={18} aria-hidden="true" /></button>
                    {openActionsMenu === `comment-${reply.id}` && <div className="community-actions-dropdown" role="menu">
                      {reply.author.id === currentUserId ? <>
                        <button type="button" role="menuitem" onClick={() => { setOpenActionsMenu(null); setEditingCommentId(reply.id); setEditCommentContent(reply.content) }} disabled={savingContentId === `comment:${reply.id}`}><Pencil size={15} aria-hidden="true" /> {t('Modifier')}</button>
                        <button type="button" role="menuitem" onClick={() => { setOpenActionsMenu(null); void toggleCommentHidden(post.id, reply) }} disabled={savingContentId === `comment:${reply.id}`}>{reply.isAuthorHidden ? <Eye size={15} aria-hidden="true" /> : <EyeOff size={15} aria-hidden="true" />}{t(reply.isAuthorHidden ? 'Réafficher' : 'Masquer')}</button>
                        <button type="button" role="menuitem" className="danger" onClick={() => { setOpenActionsMenu(null); void deleteComment(post.id, reply) }} disabled={savingContentId === `comment:${reply.id}`}><Trash2 size={15} aria-hidden="true" /> {t('Supprimer')}</button>
                      </> : <button type="button" role="menuitem" onClick={() => { setOpenActionsMenu(null); setReportTarget({ targetType: 'COMMENT', targetId: reply.id }) }}><Flag size={15} aria-hidden="true" /> {t('Signaler')}</button>}
                    </div>}
                  </div>
                  </div>
                  <div className="community-comment-reactions community-comment-reactions-reply"><ContentReactionBar targetType="COMMENT" targetId={reply.id} reactions={reply.reactions ?? []} disabled={reply.isAuthorHidden || post.isAuthorHidden} onChange={(reactions) => updateReactionSummaries(post.id, 'COMMENT', reply.id, reactions)} onError={setError} /></div>
                </div>)}
                {!post.isAuthorHidden && !item.isAuthorHidden && replyingTo?.postId === post.id && replyingTo.commentId === item.id && <form className="community-comment-form community-reply-form" onSubmit={(event) => { event.preventDefault(); void comment(post.id, item.id) }}><EmojiPicker label={t('Ajouter un emoji')} onSelect={(emoji) => appendCommentEmoji(replyKey, emoji)} /><input autoFocus aria-label={`${t('Répondre à')} ${authorName(item.author)}`} maxLength={2000} value={commentDrafts[replyKey] ?? ''} onChange={(event) => setCommentDrafts((current) => ({ ...current, [replyKey]: event.target.value }))} placeholder={`${t('Répondre à')} ${authorName(item.author)}…`} /><button className="outline-button compact" disabled={!commentDrafts[replyKey]?.trim() || pendingCommentIds.has(replyKey)}>{pendingCommentIds.has(replyKey) ? t('Envoi…') : t('Répondre')}</button></form>}
              </div>
            })}
          </div>
          {expandedCommentPosts.has(post.id) && !post.isAuthorHidden && <form className="community-comment-form community-main-comment" onSubmit={(event) => { event.preventDefault(); void comment(post.id) }}><div className="community-comment-avatar">A</div><EmojiPicker label={t('Ajouter un emoji')} onSelect={(emoji) => appendCommentEmoji(commentKey(post.id, null), emoji)} /><input id={`community-comment-input-${post.id}`} aria-label={`${t('Commenter')} ${post.title}`} maxLength={2000} value={commentDrafts[commentKey(post.id, null)] ?? ''} onChange={(event) => setCommentDrafts((current) => ({ ...current, [commentKey(post.id, null)]: event.target.value }))} placeholder={t('Écrire un commentaire...')} /><button className="outline-button compact" disabled={!commentDrafts[commentKey(post.id, null)]?.trim() || pendingCommentIds.has(commentKey(post.id, null))}>{pendingCommentIds.has(commentKey(post.id, null)) ? t('Envoi…') : t('Publier')}</button></form>}
        </article>
      })}</div>}
      {remoteSearchActive && communitySearchData?.query === normalizedSearch && communitySearchData.hasMore && <button type="button" className="outline-button community-search-more" onClick={() => void loadMoreCommunityResults()}>{t('Afficher plus de résultats')}</button>}
    </section>}
    {showOffers && <section className="community-offers">
      <div className="community-section-heading"><div><span className="section-kicker">{t('PUBLIÉES PAR L’ADMINISTRATION')}</span><h2>{t('Nouvelles offres catalogue')}</h2></div></div>
      {loading ? <section className="panel empty-state">{t('Chargement des offres...')}</section> : visibleOffers.length === 0 ? <div className="panel empty-state">{t(normalizedSearch ? 'Aucune offre ne correspond à la recherche.' : 'Aucune offre publiée pour le moment.')}</div> : <div className="community-offer-grid">{visibleOffers.map((offer) => <article className="community-offer" key={offer.id}>
        <span className="product-tag">{t('OFFRE CATALOGUE')}</span><h3>{offer.title}</h3><p>{offer.description}</p><div><strong>{t('Public cible')}</strong><p>{offer.targetAudience}</p></div><div><strong>{t('Argumentaire')}</strong><p>{offer.salesPitch}</p></div>
        {offer.publishedAt && <time>{new Date(offer.publishedAt).toLocaleDateString(language === 'en' ? 'en-US' : 'fr-FR')}</time>}
      </article>)}</div>}
    </section>}
      </div>
      <aside className="community-side-panel" aria-label={t('Informations de la communauté')}>
        <section className="community-access-panel">
          <div className="community-side-heading">
            <div className="community-side-heading-icon"><Inbox size={17} aria-hidden="true" /></div>
            <div className="community-access-header-actions">
              <span className="community-request-count" aria-label={`${accessRequests.length} ${t('Demandes en attente')}`}>
                {accessRequestsLoading ? '…' : accessRequests.length}
              </span>
              <button
                type="button"
                className="community-access-refresh"
                aria-label={t('Actualiser les demandes')}
                onClick={refreshAccessRequests}
                disabled={accessRequestsLoading || accessRequestsRefreshing}
              >
                <RefreshCw size={14} aria-hidden="true" />
              </button>
            </div>
          </div>
          <h2>{t('Demandes d’accès')}</h2>
          <p className="community-side-description">{t('Demandes réelles envoyées par les agents pour accéder à vos prospects.')}</p>
          {accessRequestsLoading ? (
            <div className="community-access-feedback" role="status">{t('Chargement des demandes…')}</div>
          ) : accessRequestsError ? (
            <div className="community-access-feedback community-access-error" role="alert">
              <span>{accessRequestsError}</span>
              <button type="button" onClick={refreshAccessRequests} disabled={accessRequestsRefreshing}>
                {t('Réessayer')}
              </button>
            </div>
          ) : accessRequests.length === 0 ? (
            <div className="community-access-feedback">
              <strong>{t('Aucune demande en attente')}</strong>
              <span>{t('Les nouvelles demandes d’accès à vos prospects apparaîtront ici.')}</span>
            </div>
          ) : (
            <div className="community-access-list" aria-live="polite">
              {[...accessRequests]
                .sort((a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt))
                .slice(0, 3)
                .map((request) => {
                  const requesterInitials = request.requester.name
                    .trim()
                    .split(/\s+/)
                    .map((part) => part[0])
                    .slice(0, 2)
                    .join('')
                    .toUpperCase()
                  const expiresAt = Date.parse(request.expiresAt)
                  const isExpired = Number.isFinite(expiresAt) && expiresAt <= Date.now()
                  return (
                    <article className="community-access-request" key={request.id}>
                      <span className="community-request-avatar">{requesterInitials}</span>
                      <div className="community-request-copy">
                        <strong>{request.requester.name}</strong>
                        <span>{t('Demande d’accès au prospect')}</span>
                        <small>{request.prospectName}</small>
                      </div>
                      <time><Clock3 size={12} aria-hidden="true" /> {formatAntananarivoDate(request.requestedAt, language)}</time>
                      <span className={`community-request-status${isExpired ? ' expired' : ''}`}>
                        {t(isExpired ? 'Expirée' : 'À examiner')}
                      </span>
                      <button type="button" className="community-request-action" onClick={onOpenAccessRequests}>
                        {t('Examiner')} <ArrowRight size={13} aria-hidden="true" />
                      </button>
                    </article>
                  )
                })}
            </div>
          )}
          {accessRequests.length > 3 && !accessRequestsLoading && (
            <button type="button" className="community-access-link" onClick={onOpenAccessRequests}>
              {t('Voir toutes les demandes')} <ArrowRight size={15} aria-hidden="true" />
            </button>
          )}
        </section>
        <AdvertisementSidebar />
        <section className="community-side-tip">
          <span className="community-side-tip-label">{t('À SAVOIR')}</span>
          <p>{t('Vérifiez le score de confiance et les ventes réussies avant d’accorder un accès.')}</p>
        </section>
      </aside>
    </div>
    {composer && <div className="modal-backdrop community-composer-backdrop" onClick={() => setComposer(false)}><form className="modal community-composer" onSubmit={publish} onClick={(event) => event.stopPropagation()}><button type="button" className="modal-close" onClick={() => setComposer(false)} aria-label={t('Fermer')}>×</button><p className="eyebrow">{t('COMMUNAUTÉ TY SY NDAY')}</p><h2>{t('Nouvelle publication')}</h2><label>{t('Catégorie')}<select value={category} onChange={(event) => setCategory(event.target.value as typeof category)}><option value="Discussion">{t('Discussion')}</option><option value="Question">{t('Question')}</option><option value="Astuce">{t('Astuce')}</option></select></label><label>{t('Titre')}<input required minLength={3} maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} /><EmojiPicker label={t('Ajouter un emoji')} onSelect={(emoji) => setTitle((current) => `${current}${emoji}`)} /></label><label>{t('Message')}<textarea className="community-textarea" required maxLength={3000} value={content} onChange={(event) => setContent(event.target.value)} placeholder={t('Partagez une astuce ou posez une question...')} /><EmojiPicker label={t('Ajouter un emoji')} onSelect={(emoji) => setContent((current) => `${current}${emoji}`)} /></label><div className="community-image-picker"><input ref={mediaInput} id="community-post-media-input" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={selectMedia} aria-describedby={mediaError ? 'community-media-error' : undefined} /><button type="button" className="outline-button community-image-select" onClick={() => mediaInput.current?.click()}><ImagePlus size={17} aria-hidden="true" /><Video size={17} aria-hidden="true" /> {t('Ajouter une photo ou vidéo')}</button><small>{t('Images JPEG/PNG/WebP · 5 Mo max. | Vidéos MP4/WebM · 50 Mo max.')}</small></div>{mediaError && <p className="community-image-error" id="community-media-error" role="alert">{t(mediaError)}</p>}{media && mediaPreview && <div className="community-image-preview">{media.type.startsWith('video/') ? <video src={mediaPreview} controls playsInline /> : <img src={mediaPreview} alt={`${t('Aperçu de')} ${media.name}`} />}<div><strong>{media.name}</strong><small>{(media.size / (1024 * 1024)).toLocaleString(language === 'en' ? 'en-US' : 'fr-FR', { maximumFractionDigits: 1 })} {language === 'en' ? 'MB' : 'Mo'}</small></div><button type="button" className="community-image-remove" aria-label={t('Retirer le média')} onClick={() => { setSelectedMedia(null); setMediaError('') }}><X size={17} aria-hidden="true" /></button></div>}<div className="modal-actions"><button type="button" className="outline-button" onClick={() => setComposer(false)}>{t('Annuler')}</button><button className="primary-button" disabled={saving}>{saving ? t('Publication...') : t('Publier')}</button></div></form></div>}
    {reportTarget && <div className="modal-backdrop" onClick={() => setReportTarget(null)}><form className="modal" onSubmit={submitReport} onClick={(event) => event.stopPropagation()}><button type="button" className="modal-close" onClick={() => setReportTarget(null)} aria-label={t('Fermer')}>×</button><p className="eyebrow">{t('MODÉRATION')}</p><h2>{t('Signaler ce contenu')}</h2><p className="modal-intro">{t('Le signalement sera transmis à l’administration pour examen.')}</p><label>{t('Motif')}<input required minLength={5} maxLength={500} value={reportReason} onChange={(event) => setReportReason(event.target.value)} /></label><div className="modal-actions"><button type="button" className="outline-button" onClick={() => setReportTarget(null)}>{t('Annuler')}</button><button className="primary-button" disabled={saving}>{saving ? t('Envoi...') : t('Envoyer le signalement')}</button></div></form></div>}
  </>
}
