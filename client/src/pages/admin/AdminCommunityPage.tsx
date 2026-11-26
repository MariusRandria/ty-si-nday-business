import { Fragment, useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, Megaphone, Pin, PinOff, Plus, Search, Send, Trash2, Video, X } from 'lucide-react'
import api, { type CommunityContentReport, type CommunityPost } from '../../api/client'
import { Modal } from '../../components/ui/Modal'
import { CommunityOfficialBadge } from '../../components/ui/CommunityOfficialBadge'
import { AdminTotpCodeField } from '../../components/admin/AdminTotpCodeField'
import { CommunityPostGallery } from '../../components/CommunityPostGallery'
import { notify } from '../../utils/toast'

type AdminCommunityTab = 'posts' | 'reports'
type PostCategory = 'Discussion' | 'Question' | 'Astuce'
type PostAuthorFilter = 'ALL' | 'ADMIN' | 'AGENT'
type PostMediaFilter = 'ALL' | 'TEXT' | 'IMAGE' | 'VIDEO'
type PostSort = 'RECENT' | 'OLDEST' | 'POPULAR'
type ReportTypeFilter = 'ALL' | 'POST' | 'COMMENT'
type DraftMedia = { file: File; url: string }

const MAX_COMMUNITY_POST_MEDIA_FILES = 6

function isVideo(url: string) {
  return /\.(mp4|webm)(?:$|[?#])/i.test(url)
}

function normalizeSearchText(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('fr')
}

function authorName(post: CommunityPost) {
  if (post.author.role === 'ADMIN' || post.author.role === 'SUPER_ADMIN') return 'TY SY NDAY'
  const profile = post.author.agentProfile
  return profile ? `${profile.firstName} ${profile.lastName}` : `Agent #${post.author.id}`
}

export default function AdminCommunityPage() {
  const [tab, setTab] = useState<AdminCommunityTab>('posts')
  const [postSearch, setPostSearch] = useState('')
  const [postCategoryFilter, setPostCategoryFilter] = useState('ALL')
  const [postAuthorFilter, setPostAuthorFilter] = useState<PostAuthorFilter>('ALL')
  const [postMediaFilter, setPostMediaFilter] = useState<PostMediaFilter>('ALL')
  const [postSort, setPostSort] = useState<PostSort>('RECENT')
  const [reportSearch, setReportSearch] = useState('')
  const [reportTypeFilter, setReportTypeFilter] = useState<ReportTypeFilter>('ALL')
  const [posts, setPosts] = useState<CommunityPost[]>([])
  const [reports, setReports] = useState<CommunityContentReport[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [publishError, setPublishError] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [busyPostId, setBusyPostId] = useState<number | null>(null)
  const [expandedPostId, setExpandedPostId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<CommunityPost | null>(null)
  const [deleteCode, setDeleteCode] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deletingPost, setDeletingPost] = useState(false)
  const [composerOpen, setComposerOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [category, setCategory] = useState<PostCategory>('Discussion')
  const [mediaFiles, setMediaFiles] = useState<DraftMedia[]>([])
  const [mediaError, setMediaError] = useState('')
  const [publishing, setPublishing] = useState(false)
  const mediaInput = useRef<HTMLInputElement>(null)
  const mediaFilesRef = useRef<DraftMedia[]>([])

  async function refresh() {
    setError('')
    try {
      const [nextPosts, nextReports] = await Promise.all([api.adminCommunityPosts(), api.adminCommunityReports()])
      setPosts(nextPosts)
      setReports(nextReports)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Impossible de charger la communauté.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.all([api.adminCommunityPosts(), api.adminCommunityReports()])
      .then(([nextPosts, nextReports]) => {
        if (active) {
          setPosts(nextPosts)
          setReports(nextReports)
        }
      })
      .catch((caught) => { if (active) setError(caught instanceof Error ? caught.message : 'Impossible de charger la communauté.') })
      .finally(() => { if (active) setLoading(false) })
    return () => {
      active = false
      mediaFilesRef.current.forEach(({ url }) => URL.revokeObjectURL(url))
    }
  }, [])

  function clearMediaFiles() {
    mediaFilesRef.current.forEach(({ url }) => URL.revokeObjectURL(url))
    mediaFilesRef.current = []
    setMediaFiles([])
  }

  function openComposer() {
    setPublishError('')
    setComposerOpen(true)
  }

  function closeComposer() {
    if (!publishing) setComposerOpen(false)
  }

  function addMediaFiles(event: ChangeEvent<HTMLInputElement>) {
    const incoming = Array.from(event.currentTarget.files ?? [])
    event.currentTarget.value = ''
    if (incoming.length === 0) return
    const nextCount = mediaFilesRef.current.length + incoming.length
    if (nextCount > MAX_COMMUNITY_POST_MEDIA_FILES) {
      setMediaError(`Ajoutez au maximum ${MAX_COMMUNITY_POST_MEDIA_FILES} médias.`)
      return
    }
    const invalidFile = incoming.find((file) => !['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'].includes(file.type))
    if (invalidFile) {
      setMediaError('Formats acceptés : photos JPEG, PNG, WebP ou une vidéo MP4/WebM.')
      return
    }
    const oversizedFile = incoming.find((file) => file.size > (file.type.startsWith('video/') ? 50 : 5) * 1024 * 1024)
    if (oversizedFile) {
      setMediaError(`${oversizedFile.name} dépasse la taille maximale autorisée.`)
      return
    }
    const nextFiles = [...mediaFilesRef.current.map(({ file }) => file), ...incoming]
    if (nextFiles.some((file) => file.type.startsWith('video/')) && nextFiles.length > 1) {
      setMediaError('Une vidéo doit être publiée seule. Ajoutez plusieurs photos ou une seule vidéo.')
      return
    }
    setMediaError('')
    const next = [...mediaFilesRef.current, ...incoming.map((file) => ({ file, url: URL.createObjectURL(file) }))]
    mediaFilesRef.current = next
    setMediaFiles(next)
  }

  function removeMediaFile(index: number) {
    const removed = mediaFilesRef.current[index]
    if (removed) URL.revokeObjectURL(removed.url)
    const next = mediaFilesRef.current.filter((_, fileIndex) => fileIndex !== index)
    mediaFilesRef.current = next
    setMediaFiles(next)
    setMediaError('')
  }

  function moveMediaFile(index: number, offset: -1 | 1) {
    const targetIndex = index + offset
    if (targetIndex < 0 || targetIndex >= mediaFilesRef.current.length) return
    const next = [...mediaFilesRef.current]
    ;[next[index], next[targetIndex]] = [next[targetIndex], next[index]]
    mediaFilesRef.current = next
    setMediaFiles(next)
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setPublishing(true)
    setPublishError('')
    try {
      const post = await api.createAdminCommunityPost({ title, content, category }, mediaFiles.map(({ file }) => file))
      setPosts((current) => [post, ...current])
      setTitle('')
      setContent('')
      setCategory('Discussion')
      clearMediaFiles()
      setMediaError('')
      setComposerOpen(false)
      notify('La publication de l’administration est en ligne.', 'success')
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Impossible de publier le contenu.'
      setPublishError(message)
      notify(message, 'error')
    } finally {
      setPublishing(false)
    }
  }

  async function moderate(report: CommunityContentReport, action: 'HIDE' | 'DISMISS') {
    setBusyId(report.id)
    setError('')
    try {
      await api.moderateCommunityReport(report.id, action)
      setReports((current) => current.filter((item) => item.id !== report.id))
      notify(action === 'HIDE' ? 'Contenu masqué et signalement traité.' : 'Signalement classé sans suite.', 'success')
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Impossible de traiter le signalement.'
      setError(message)
      notify(message, 'error')
    } finally { setBusyId(null) }
  }

  async function togglePostArchive(post: CommunityPost) {
    if (busyPostId !== null) return
    const archived = !post.isHidden
    setBusyPostId(post.id)
    setError('')
    try {
      const isHidden = await api.setAdminCommunityPostArchived(post.id, archived)
      setPosts((current) => current.map((item) => item.id === post.id ? { ...item, isHidden } : item))
      notify(archived ? 'Publication archivée et masquée aux agents.' : 'Publication restaurée dans la communauté.', 'success')
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Impossible de modifier l’archivage de la publication.'
      setError(message)
      notify(message, 'error')
    } finally { setBusyPostId(null) }
  }

  async function togglePostPin(post: CommunityPost) {
    if (busyPostId !== null) return
    const pinned = !post.isPinned
    setBusyPostId(post.id)
    setError('')
    try {
      const isPinned = await api.setAdminCommunityPostPinned(post.id, pinned)
      setPosts((current) => current.map((item) => item.id === post.id ? { ...item, isPinned } : item))
      notify(pinned ? 'Publication épinglée dans le fil.' : 'Publication retirée des publications épinglées.', 'success')
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Impossible de modifier l’épinglage de la publication.'
      setError(message)
      notify(message, 'error')
    } finally { setBusyPostId(null) }
  }

  function requestPostDeletion(post: CommunityPost) {
    setDeleteTarget(post)
    setDeleteCode('')
    setDeleteError('')
  }

  function closePostDeletion() {
    if (deletingPost) return
    setDeleteTarget(null)
    setDeleteCode('')
    setDeleteError('')
  }

  async function deletePost(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!deleteTarget || deletingPost) return
    const code = deleteCode.trim()
    if (!/^\d{6}$/.test(code)) {
      setDeleteError('Saisissez un nouveau code administrateur à 6 chiffres.')
      return
    }
    setDeleteCode('')
    setDeletingPost(true)
    setDeleteError('')
    try {
      await api.deleteAdminCommunityPost(deleteTarget.id, code)
      setPosts((current) => current.filter((post) => post.id !== deleteTarget.id))
      setExpandedPostId((current) => current === deleteTarget.id ? null : current)
      notify('Publication supprimée.', 'success')
      setDeleteTarget(null)
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Impossible de supprimer la publication.'
      setDeleteError(message)
      notify(message, 'error')
    } finally { setDeletingPost(false) }
  }

  const filteredPosts = posts.filter((post) => {
    const query = normalizeSearchText(postSearch.trim())
    const searchable = normalizeSearchText([
      post.title,
      post.content,
      post.category.name,
      authorName(post),
      ...post.comments.flatMap((comment) => [comment.content, comment.author.agentProfile?.firstName ?? '', comment.author.agentProfile?.lastName ?? '']),
    ].join(' '))
    const isAdminPost = post.author.role === 'ADMIN' || post.author.role === 'SUPER_ADMIN'
    const mediaUrls = post.media?.length ? post.media.map((item) => item.fileUrl) : post.imageUrl ? [post.imageUrl] : []
    const mediaMatches = postMediaFilter === 'ALL'
      || (postMediaFilter === 'TEXT' && mediaUrls.length === 0)
      || (postMediaFilter === 'VIDEO' && mediaUrls.some(isVideo))
      || (postMediaFilter === 'IMAGE' && mediaUrls.some((url) => !isVideo(url)))
    return (!query || query.split(/\s+/).every((term) => searchable.includes(term)))
      && (postCategoryFilter === 'ALL' || post.category.name.toLocaleLowerCase('fr') === postCategoryFilter.toLocaleLowerCase('fr'))
      && (postAuthorFilter === 'ALL' || (postAuthorFilter === 'ADMIN' ? isAdminPost : !isAdminPost))
      && mediaMatches
  }).sort((left, right) => {
    if (postSort === 'POPULAR') return right.likesCount - left.likesCount || Date.parse(right.createdAt) - Date.parse(left.createdAt)
    return postSort === 'OLDEST'
      ? Date.parse(left.createdAt) - Date.parse(right.createdAt)
      : Date.parse(right.createdAt) - Date.parse(left.createdAt)
  })

  const filteredReports = reports.filter((report) => {
    const query = normalizeSearchText(reportSearch.trim())
    const searchable = normalizeSearchText([
      report.reason,
      report.reporter.email,
      report.target?.title ?? '',
      report.target?.content ?? '',
      report.target?.post?.title ?? '',
    ].join(' '))
    return (!query || query.split(/\s+/).every((term) => searchable.includes(term)))
      && (reportTypeFilter === 'ALL' || report.targetType === reportTypeFilter)
  })

  return <>
    <section className="page-heading admin-community-heading">
      <div><p className="eyebrow"><Megaphone size={15} aria-hidden="true" /> ESPACE COMMUNAUTAIRE</p><h1>Actualités de la communauté</h1><p className="intro">Consultez les publications des agents, partagez les actualités officielles et traitez les signalements.</p></div>
      <button className="outline-button" type="button" onClick={() => { setLoading(true); void refresh() }}>Actualiser</button>
    </section>
    <nav className="admin-community-tabs" aria-label="Sections de la communauté">
      <button type="button" className={tab === 'posts' ? 'active' : ''} onClick={() => setTab('posts')}>Publications <span>{posts.length}</span></button>
      <button type="button" className={tab === 'reports' ? 'active' : ''} onClick={() => setTab('reports')}>Signalements <span>{reports.length}</span></button>
    </nav>
    {error && <div className="settings-error" role="alert">{error}</div>}
    {tab === 'posts' && <>
      <section className="panel admin-community-publish">
        <div className="admin-community-publish-copy"><span className="admin-community-publish-icon"><Megaphone size={20} aria-hidden="true" /></span><div><p className="section-kicker">COMMUNIQUÉ OFFICIEL</p><h2>Partager une actualité</h2><p>Votre publication sera mise en avant dans le fil des agents avec le badge officiel.</p></div></div>
        <button className="primary-button" type="button" onClick={openComposer}><Plus size={17} /> Nouvelle publication</button>
      </section>
      <Modal
        open={composerOpen}
        className="admin-community-dialog"
        title="Nouvelle publication"
        onClose={closeComposer}
        footer={<div className="admin-community-modal-footer">
          <small>Visible par les agents · 6 photos max. (5 Mo chacune) · vidéo seule, 50 Mo max.</small>
          <div><button type="button" className="outline-button" onClick={closeComposer} disabled={publishing}>Annuler</button><button type="submit" form="admin-community-publish-form" className="primary-button" disabled={publishing || !title.trim() || !content.trim()}><Send size={16} />{publishing ? 'Publication…' : 'Publier'}</button></div>
        </div>}
      >
        <div className="admin-community-modal-intro"><span className="admin-community-modal-icon"><Megaphone size={19} aria-hidden="true" /></span><div><p className="section-kicker">COMMUNIQUÉ OFFICIEL · TY SY NDAY</p><p>Partagez une information importante avec les agents de la communauté.</p></div></div>
        <form id="admin-community-publish-form" className="admin-community-composer-modal" onSubmit={(event) => void publish(event)}>
          <div className="admin-community-form-grid">
            <label className="admin-community-category-field">Catégorie<select value={category} onChange={(event) => setCategory(event.target.value as PostCategory)}><option>Discussion</option><option>Question</option><option>Astuce</option></select></label>
            <label>Titre<input required minLength={3} maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Donnez un titre clair à votre publication" /></label>
            <label className="admin-community-message-field">Message<textarea required maxLength={3000} value={content} onChange={(event) => setContent(event.target.value)} placeholder="Rédigez votre annonce…" /></label>
          </div>
          <div className="admin-community-media-picker">
            <input ref={mediaInput} type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={addMediaFiles} />
            <button type="button" className="outline-button compact" onClick={() => mediaInput.current?.click()}><ImagePlus size={16} /><Video size={16} /> Ajouter des photos</button>
            <small>JPEG, PNG ou WebP · jusqu’à {MAX_COMMUNITY_POST_MEDIA_FILES} photos. Une vidéo MP4/WebM peut être publiée seule.</small>
          </div>
          {mediaError && <p className="community-image-error" role="alert">{mediaError}</p>}
          {mediaFiles.length > 0 && <>
            <CommunityPostGallery
              media={mediaFiles.map(({ url }, position) => ({ id: position, fileUrl: url, position }))}
              title={title || 'Aperçu de la publication'}
            />
            <div className="admin-community-media-list" aria-label="Ordre des médias de la publication">
              {mediaFiles.map(({ file }, index) => <div className="admin-community-media-item" key={`${file.name}-${file.lastModified}-${index}`}>
                <span className="admin-community-media-position">{String(index + 1).padStart(2, '0')}</span>
                <span className="admin-community-media-name"><strong>{file.name}</strong><small>{file.type.startsWith('video/') ? 'Vidéo' : 'Photo'} · {(file.size / (1024 * 1024)).toFixed(1)} Mo</small></span>
                <div className="admin-community-media-actions">
                  <button type="button" className="admin-community-icon-action" aria-label={`Monter le média ${index + 1}`} title="Monter" disabled={index === 0} onClick={() => moveMediaFile(index, -1)}><ArrowUp size={15} aria-hidden="true" /></button>
                  <button type="button" className="admin-community-icon-action" aria-label={`Descendre le média ${index + 1}`} title="Descendre" disabled={index === mediaFiles.length - 1} onClick={() => moveMediaFile(index, 1)}><ArrowDown size={15} aria-hidden="true" /></button>
                  <button type="button" className="admin-community-icon-action danger" aria-label={`Retirer le média ${index + 1}`} title="Retirer" onClick={() => removeMediaFile(index)}><X size={15} aria-hidden="true" /></button>
                </div>
              </div>)}
            </div>
          </>}
          {publishError && <p className="settings-error admin-community-publish-error" role="alert">{publishError}</p>}
        </form>
      </Modal>
      <section className="admin-community-filter-panel" aria-label="Recherche et filtres des publications">
        <label className="admin-community-search"><Search size={18} aria-hidden="true" /><input type="search" value={postSearch} onChange={(event) => setPostSearch(event.target.value)} placeholder="Rechercher une publication, un auteur ou un commentaire…" aria-label="Rechercher les publications" />{postSearch && <button type="button" aria-label="Effacer la recherche" onClick={() => setPostSearch('')}><X size={16} /></button>}</label>
        <div className="admin-community-filters">
          <label>Catégorie<select value={postCategoryFilter} onChange={(event) => setPostCategoryFilter(event.target.value)}><option value="ALL">Toutes</option><option>Discussion</option><option>Question</option><option>Astuce</option></select></label>
          <label>Auteur<select value={postAuthorFilter} onChange={(event) => setPostAuthorFilter(event.target.value as PostAuthorFilter)}><option value="ALL">Tous les auteurs</option><option value="ADMIN">Administration</option><option value="AGENT">Agents</option></select></label>
          <label>Média<select value={postMediaFilter} onChange={(event) => setPostMediaFilter(event.target.value as PostMediaFilter)}><option value="ALL">Tous les formats</option><option value="TEXT">Texte seul</option><option value="IMAGE">Avec image</option><option value="VIDEO">Avec vidéo</option></select></label>
          <label>Trier par<select value={postSort} onChange={(event) => setPostSort(event.target.value as PostSort)}><option value="RECENT">Plus récentes</option><option value="OLDEST">Plus anciennes</option><option value="POPULAR">Plus populaires</option></select></label>
        </div>
        <p className="admin-community-result-count">{filteredPosts.length} publication{filteredPosts.length === 1 ? '' : 's'} affichée{filteredPosts.length === 1 ? '' : 's'} sur {posts.length}</p>
      </section>
      {loading ? <section className="panel empty-state">Chargement des publications…</section> : filteredPosts.length === 0 ? <section className="panel empty-state">{posts.length ? 'Aucune publication ne correspond à ces critères.' : 'Aucune publication dans la communauté pour le moment.'}</section> : <section className="admin-community-table-wrap">
        <table className="admin-community-table">
          <thead><tr><th>Publication</th><th>Auteur</th><th>Catégorie</th><th>Date</th><th>État</th><th>Activité</th><th><span className="sr-only">Actions</span></th></tr></thead>
          <tbody>{filteredPosts.map((post) => {
            const expanded = expandedPostId === post.id
            const postBusy = busyPostId === post.id
            return <Fragment key={post.id}>
              <tr className={post.isHidden ? 'is-archived' : ''}>
                <td className="admin-community-table-title"><strong title={post.title}>{post.title}</strong><small>#{post.id}</small></td>
                <td><span className="admin-community-table-author">{authorName(post)}{(post.author.role === 'ADMIN' || post.author.role === 'SUPER_ADMIN') && <CommunityOfficialBadge />}</span></td>
                <td>{post.category.name}</td>
                <td><time dateTime={post.createdAt}>{new Date(post.createdAt).toLocaleDateString('fr-FR')}</time></td>
                <td><div className="admin-community-statuses"><span className={post.isHidden ? 'archived' : post.isAuthorHidden ? 'author-hidden' : 'visible'}>{post.isHidden ? 'Archivée' : post.isAuthorHidden ? 'Masquée par l’auteur' : 'En ligne'}</span>{post.isPinned && <span className="pinned">Épinglée</span>}</div></td>
                <td>{post.likesCount} réactions · {post.comments.length} commentaires</td>
                <td><div className="admin-community-row-actions">
                  <button type="button" className="admin-community-icon-action" title={expanded ? 'Masquer le contenu' : 'Afficher le contenu'} aria-label={`${expanded ? 'Masquer' : 'Afficher'} la publication ${post.title}`} aria-expanded={expanded} onClick={() => setExpandedPostId((current) => current === post.id ? null : post.id)}>{expanded ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}</button>
                  <button type="button" className="admin-community-icon-action" title={post.isHidden ? 'Restaurer la publication' : 'Archiver la publication'} aria-label={`${post.isHidden ? 'Restaurer' : 'Archiver'} la publication ${post.title}`} disabled={postBusy || busyPostId !== null} onClick={() => void togglePostArchive(post)}>{post.isHidden ? <ArchiveRestore size={16} aria-hidden="true" /> : <Archive size={16} aria-hidden="true" />}</button>
                  <button type="button" className="admin-community-icon-action" title={post.isPinned ? 'Retirer l’épingle' : 'Épingler dans le fil'} aria-label={`${post.isPinned ? 'Retirer l’épingle de' : 'Épingler'} la publication ${post.title}`} disabled={postBusy || busyPostId !== null} onClick={() => void togglePostPin(post)}>{post.isPinned ? <PinOff size={16} aria-hidden="true" /> : <Pin size={16} aria-hidden="true" />}</button>
                  <button type="button" className="admin-community-icon-action danger" title="Supprimer la publication" aria-label={`Supprimer la publication ${post.title}`} disabled={busyPostId !== null} onClick={() => requestPostDeletion(post)}><Trash2 size={16} aria-hidden="true" /></button>
                </div></td>
              </tr>
              {expanded && <tr className="admin-community-details-row"><td colSpan={7}><section className="admin-community-details" id={`admin-community-post-details-${post.id}`}>
                <div><p className="section-kicker">CONTENU DE LA PUBLICATION · #{post.id}</p><h3>{post.title}</h3><p className="admin-community-details-copy">{post.content}</p></div>
                <CommunityPostGallery media={post.media} imageUrl={post.imageUrl} title={post.title} />
              </section></td></tr>}
            </Fragment>
          })}</tbody>
        </table>
      </section>}
    </>}
    <Modal
      open={deleteTarget !== null}
      className="admin-community-delete-dialog"
      title="Confirmer la suppression"
      onClose={closePostDeletion}
      footer={<div className="admin-community-delete-footer"><button type="button" className="outline-button" onClick={closePostDeletion} disabled={deletingPost}>Annuler</button><button type="submit" form="admin-community-delete-form" className="reject-button" disabled={deletingPost || deleteCode.length !== 6}>{deletingPost ? 'Suppression…' : 'Supprimer définitivement'}</button></div>}
    >
      <form id="admin-community-delete-form" className="admin-community-delete-form" onSubmit={(event) => void deletePost(event)}>
        <p>Pour supprimer cette publication, confirmez l’action avec un code TOTP administrateur frais.</p>
        {deleteTarget && <blockquote>{deleteTarget.title}</blockquote>}
        <AdminTotpCodeField label="Code administrateur" value={deleteCode} onChange={setDeleteCode} autoComplete="one-time-code" required />
        {deleteError && <p className="settings-error" role="alert">{deleteError}</p>}
      </form>
    </Modal>
    {tab === 'reports' && <>
      <section className="admin-community-filter-panel" aria-label="Recherche et filtres des signalements">
        <label className="admin-community-search"><Search size={18} aria-hidden="true" /><input type="search" value={reportSearch} onChange={(event) => setReportSearch(event.target.value)} placeholder="Rechercher un motif ou un déclarant…" aria-label="Rechercher les signalements" />{reportSearch && <button type="button" aria-label="Effacer la recherche" onClick={() => setReportSearch('')}><X size={16} /></button>}</label>
        <div className="admin-community-filters admin-community-report-filters"><label>Type de contenu<select value={reportTypeFilter} onChange={(event) => setReportTypeFilter(event.target.value as ReportTypeFilter)}><option value="ALL">Tous les signalements</option><option value="POST">Publications</option><option value="COMMENT">Commentaires</option></select></label></div>
        <p className="admin-community-result-count">{filteredReports.length} signalement{filteredReports.length === 1 ? '' : 's'} à traiter</p>
      </section>
      {loading ? <section className="panel empty-state">Chargement des signalements…</section> : filteredReports.length === 0 ? <section className="panel empty-state">{reports.length ? 'Aucun signalement ne correspond à cette recherche.' : 'Aucun signalement en attente.'}</section> : <section className="community-moderation-list">{filteredReports.map((report) => {
      const comment = report.targetType === 'COMMENT'
      const reportContent = report.target?.content ?? 'Le contenu signalé est introuvable ou déjà supprimé.'
      return <article className="panel community-moderation-item" key={report.id}>
        <div><span className="section-kicker">{comment ? 'COMMENTAIRE' : 'PUBLICATION'} · {new Date(report.createdAt).toLocaleString('fr-FR')}</span><h2>{comment ? report.target?.post?.title ?? 'Commentaire' : report.target?.title ?? 'Publication'}</h2><blockquote>{reportContent}</blockquote><p><strong>Motif :</strong> {report.reason}</p><small>Signalé par {report.reporter.email}</small></div>
        <div className="action-group"><button className="reject-button" disabled={busyId === report.id} onClick={() => void moderate(report, 'HIDE')}>{busyId === report.id ? 'Traitement...' : 'Masquer le contenu'}</button><button className="outline-button compact" disabled={busyId === report.id} onClick={() => void moderate(report, 'DISMISS')}>Classer sans suite</button></div>
      </article>
      })}</section>}
    </>}
  </>
}
