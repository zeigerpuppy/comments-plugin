import { CommentsPanel } from './panel'
import { appendThreadReplyRecord, createThreadRecord, listThreads, patchThreadRecord } from './records'
import {
  createId,
  createAnchorSnapshot,
  resolveAnchor,
} from './anchors'
import { syncPreviewMarkers, cleanupPreviewMarkers } from './preview-markers'
import type {
  CommentItem,
  CommentThreadData,
  CommentThreadRecord,
  DocumentEditorContext,
  EditorRange,
  ResolvedAnchor,
} from './types'

type ControllerState = {
  loading: boolean
  readOnly: boolean
  threads: CommentThreadRecord[]
  visibleThreads: CommentThreadRecord[]
  anchors: Record<string, ResolvedAnchor>
  activeThreadId: string | null
  selectionText: string
  newThreadBody: string
  newThreadTags: string
  replyDrafts: Record<string, string>
  replyOpen: Record<string, boolean>
  tagEditorsOpen: Record<string, boolean>
  search: string
  tagFilter: string
  showResolved: boolean
  alwaysHighlight: boolean
  composerOpen: boolean
  filtersOpen: boolean
}

type EditorDecoration = {
  id?: string
  range: EditorRange
  className?: string
  glyphMarginClassName?: string
  hoverMessage?: string
}

export class CommentsController {
  private threads: CommentThreadRecord[] = []
  private anchors: Record<string, ResolvedAnchor> = {}
  private activeThreadId: string | null = null
  private selectionText = ''
  private newThreadBody = ''
  private newThreadTags = ''
  private replyDrafts: Record<string, string> = {}
  private replyOpen: Record<string, boolean> = {}
  private tagEditorsOpen: Record<string, boolean> = {}
  private search = ''
  private tagFilter = ''
  private showResolved = false
  private alwaysHighlight = false
  private composerOpen = false
  private filtersOpen = false
  private loading = true
  private paneActive = false
  private panel: CommentsPanel | null = null
  private panelRegistration: { dispose(): void } | null = null
  private disposers: Array<() => void> = []
  private decorationDisposer: (() => void) | null = null
  private hiddenRangeDisposer: (() => void) | null = null
  private decorationLinkHandler: ((e: Event) => void) | null = null
  private glyphClickHandler: (() => void) | null = null
  private decorationByLine: Map<number, string> = new Map()

  constructor(private readonly ctx: DocumentEditorContext) {}

  async load() {
    this.loading = true
    this.render()
    try {
      await this.loadSettings()
      this.threads = await listThreads(this.ctx)
      this.recomputeAnchors()
    } catch (error) {
      console.error('[comments] failed to load threads', error)
      this.ctx.toast('error', 'Failed to load comments')
    } finally {
      this.loading = false
      this.syncDecorations()
      this.render()
    }
  }

  mountDocumentPane() {
    this.panelRegistration = this.ctx.documentPanes.register({
      id: 'comments',
      title: 'Comments',
      order: 100,
      icon: 'message-square',
      render: (container) => {
        this.setPaneActive(true)
        this.panel = new CommentsPanel(container, this)
        this.panel.render()
        return () => {
          this.panel?.dispose()
          this.panel = null
          this.setPaneActive(false)
        }
      },
    })

    this.disposers.push(this.ctx.editor.onSelectionChange((selection) => {
      this.selectionText = selection?.text || ''
      this.render()
    }))
    this.disposers.push(this.ctx.document.onContentChange(() => {
      this.recomputeAnchors()
      this.sortThreads()
      this.syncDecorations()
      this.render()
    }))

    // Add click handler for decoration links
    this.setupDecorationLinkHandler()
    
    // Add click handler for glyph margin
    this.setupGlyphClickHandler()
  }

  private setupGlyphClickHandler() {
    this.glyphClickHandler = this.ctx.editor.onGlyphClick((lineNumber, _className) => {
      console.log('[comments] glyph clicked on line', lineNumber)
      console.log('[comments] decorationByLine size:', this.decorationByLine.size)
      console.log('[comments] decorationByLine entries:', Array.from(this.decorationByLine.entries()))
      const tid = this.decorationByLine.get(lineNumber)
      console.log('[comments] found thread ID:', tid)
      if (tid) {
        // Open the Comments pane if it's not already active
        if (!this.paneActive) {
          console.log('[comments] pane not active, opening comments pane')
          // Use the panel registration to open the pane (using type assertion since SDK types are outdated)
          ;(this.panelRegistration as any)?.open()
        }
        this.setActiveThread(tid)
      } else {
        console.log('[comments] no thread found for line', lineNumber)
      }
    })
  }

  private setupDecorationLinkHandler() {
    // Listen for clicks on decoration links in hover tooltips
    // The tooltip is rendered by the editor, so we need to capture clicks globally
    this.decorationLinkHandler = (e: Event) => {
      const link = (e.target as HTMLElement).closest('.comments-decoration-link')
      if (!link) return

      const tid = link.getAttribute('data-tid')
      if (tid) {
        e.preventDefault()
        e.stopPropagation()
        this.setActiveThread(tid)
      }
    }

    document.addEventListener('click', this.decorationLinkHandler)
  }

  dispose() {
    this.decorationDisposer?.()
    this.decorationDisposer = null
    this.hiddenRangeDisposer?.()
    this.hiddenRangeDisposer = null
    cleanupPreviewMarkers()
    for (const dispose of this.disposers.splice(0)) {
      try { dispose() } catch {}
    }
    this.panelRegistration?.dispose()
    this.panelRegistration = null
    this.panel?.dispose()
    this.panel = null

    // Remove decoration link handler
    if (this.decorationLinkHandler) {
      document.removeEventListener('click', this.decorationLinkHandler)
      this.decorationLinkHandler = null
    }
    
    // Remove glyph click handler
    this.glyphClickHandler?.()
    this.glyphClickHandler = null
  }

  getState(): ControllerState {
    return {
      loading: this.loading,
      readOnly: this.ctx.document.readOnly,
      threads: this.threads,
      visibleThreads: this.filteredThreads(),
      anchors: this.anchors,
      activeThreadId: this.activeThreadId,
      selectionText: this.selectionText,
      newThreadBody: this.newThreadBody,
      newThreadTags: this.newThreadTags,
      replyDrafts: this.replyDrafts,
      replyOpen: this.replyOpen,
      tagEditorsOpen: this.tagEditorsOpen,
      search: this.search,
      tagFilter: this.tagFilter,
      showResolved: this.showResolved,
      alwaysHighlight: this.alwaysHighlight,
      composerOpen: this.composerOpen,
      filtersOpen: this.filtersOpen,
    }
  }

  setNewThreadBody(value: string) { this.newThreadBody = value }
  setNewThreadTags(value: string) { this.newThreadTags = value }
  setReplyDraft(tid: string, value: string) { this.replyDrafts = { ...this.replyDrafts, [tid]: value } }

  openReply(tid: string) {
    this.replyOpen = { ...this.replyOpen, [tid]: true }
    this.render()
  }

  closeReply(tid: string) {
    this.replyOpen = { ...this.replyOpen, [tid]: false }
    this.replyDrafts = { ...this.replyDrafts, [tid]: '' }
    this.render()
  }

  toggleTagEditor(tid: string) {
    this.tagEditorsOpen = { ...this.tagEditorsOpen, [tid]: !this.tagEditorsOpen[tid] }
    this.render()
  }

  openComposer() {
    this.composerOpen = true
    this.render()
  }

  closeComposer() {
    this.composerOpen = false
    this.newThreadBody = ''
    this.newThreadTags = ''
    this.render()
  }

  toggleFilters() {
    this.filtersOpen = !this.filtersOpen
    this.render()
  }

  setSearch(value: string) {
    this.search = value
    this.syncDecorations()
    this.render()
  }

  setTagFilter(value: string) {
    this.tagFilter = value
    this.syncDecorations()
    this.render()
  }

  setShowResolved(value: boolean) {
    this.showResolved = value
    this.syncDecorations()
    this.render()
  }

  async setAlwaysHighlight(value: boolean) {
    this.alwaysHighlight = value
    this.syncDecorations()
    this.render()
    try {
      await this.ctx.actions.exec('comments.save_settings', {
        key: 'comments:settings',
        value: { alwaysHighlight: value },
      })
    } catch (error) {
      console.error('[comments] failed to save settings', error)
      this.ctx.toast('error', 'Failed to save comment settings')
    }
  }

  setActiveThread(tid: string) {
    if (this.activeThreadId === tid) {
      this.activeThreadId = null
      this.syncDecorations()
      this.render()
      return
    }
    this.activeThreadId = tid
    this.revealThread(tid)
    this.syncDecorations()
    this.render()
  }

  async createThread() {
    const body = this.newThreadBody.trim()
    if (!body) return
    const tid = createId('thread')
    const anchor = createAnchorSnapshot(this.ctx)
    if (!anchor.ok) {
      this.ctx.toast('error', anchor.reason || 'Failed to create thread')
      return
    }

    const now = new Date().toISOString()
    const data: CommentThreadData = {
      tid,
      anchorText: anchor.anchorText,
      anchorPrefix: anchor.anchorPrefix,
      anchorSuffix: anchor.anchorSuffix,
      anchorRange: anchor.anchorRange,
      anchorOffset: anchor.anchorOffset,
      anchored: true,
      resolved: false,
      tags: parseTags(this.newThreadTags),
      comments: [this.createComment(body, now)],
      createdAt: now,
      updatedAt: now,
    }

    try {
      const record = await createThreadRecord(this.ctx, data)
      this.threads = [record, ...this.threads]
      this.activeThreadId = record.data.tid
      this.composerOpen = false
      this.newThreadBody = ''
      this.newThreadTags = ''
      if (anchor.resolved) {
        this.anchors = {
          ...this.anchors,
          [record.data.tid]: anchor.resolved,
        }
      } else {
        this.recomputeAnchors()
      }
      this.sortThreads()
      this.syncDecorations()
      this.render()
      this.ctx.toast('success', 'Comment thread created')
    } catch (error) {
      console.error('[comments] create thread failed', error)
      this.ctx.toast('error', 'Failed to save comment thread')
    }
  }

  async reply(thread: CommentThreadRecord) {
    const body = (this.replyDrafts[thread.data.tid] || '').trim()
    if (!body) return
    const now = new Date().toISOString()
    try {
      const updated = await appendThreadReplyRecord(this.ctx, thread, this.createComment(body, now))
      this.threads = this.threads.map((item) => (item.data.tid === updated.data.tid ? updated : item))
      this.replyDrafts = { ...this.replyDrafts, [thread.data.tid]: '' }
      this.replyOpen = { ...this.replyOpen, [thread.data.tid]: false }
      this.sortThreads()
      this.render()
    } catch (error) {
      console.error('[comments] add reply failed', error)
      this.ctx.toast('error', 'Failed to save reply')
    }
  }

  async toggleResolved(thread: CommentThreadRecord) {
    const nextResolved = !thread.data.resolved
    await this.patchThread(thread, {
      resolved: nextResolved,
      resolvedAt: nextResolved ? new Date().toISOString() : null,
      resolvedBy: nextResolved ? this.currentUser().id || null : null,
    })
  }

  async updateThreadTags(thread: CommentThreadRecord, value: string) {
    await this.patchThread(thread, { tags: parseTags(value) })
  }

  revealThread(tid: string) {
    const anchor = this.anchors[tid]
    if (!anchor) return
    if (anchor.targetRange) {
      this.ctx.editor.revealRange(anchor.targetRange)
      this.ctx.editor.setSelection(anchor.targetRange)
      this.ctx.editor.focus()
      return
    }
    if (anchor.anchorRange) {
      this.ctx.editor.revealLine(anchor.anchorRange.startLineNumber)
    }
    this.ctx.editor.focus()
  }

  syncDecorations() {
    this.decorationDisposer?.()
    this.hiddenRangeDisposer?.()
    this.decorationByLine.clear()
    
    const visible = this.filteredThreads()
    const highlightedThreadId = this.paneActive ? this.activeThreadId : null
    const hiddenRanges = this.threads
      .map((thread) => this.anchors[thread.data.tid]?.hiddenRange)
      .filter((range): range is EditorRange => Boolean(range))
    const decorations = visible.flatMap((thread) => {
      const anchor = this.anchors[thread.data.tid]
      if (!anchor) return []
      const items: EditorDecoration[] = []
      let range = anchor.targetRange
      if (!range) return items

      // Expand zero-width ranges (single-point anchors) to include the character at that position
      if (range.startLineNumber === range.endLineNumber && range.startColumn === range.endColumn) {
        range = {
          startLineNumber: range.startLineNumber,
          startColumn: range.startColumn,
          endLineNumber: range.endLineNumber,
          endColumn: range.startColumn + 1,
        }
      }

      // Track decoration by line number for glyph click handling
      this.decorationByLine.set(range.startLineNumber, thread.data.tid)
      console.log('[comments] tracked decoration for line', range.startLineNumber, 'thread', thread.data.tid)

      const active = highlightedThreadId === thread.data.tid
      const shouldHighlight = this.alwaysHighlight || active
      items.push({
        id: thread.data.tid,
        range,
        className: [
          'comments-decoration',
          active ? 'comments-decoration-active' : '',
          thread.data.resolved ? 'comments-decoration-resolved' : '',
          !anchor.anchored ? 'comments-decoration-missing' : '',
        ].filter(Boolean).join(' '),
        glyphMarginClassName: thread.data.resolved
          ? 'comments-glyph-resolved'
          : 'comments-glyph',
        hoverMessage: thread.data.resolved
          ? '<a href="#" class="comments-decoration-link" data-tid="' + thread.data.tid + '">Open comment thread</a>'
          : '<a href="#" class="comments-decoration-link" data-tid="' + thread.data.tid + '">Open comment thread</a>',
      })
      return items
    })
    this.hiddenRangeDisposer = this.ctx.editor.setHiddenRanges(
      'comments:hidden-source',
      uniqueRanges(hiddenRanges).map((range) => ({ range })),
    )
    this.decorationDisposer = this.ctx.editor.setDecorations('comments', decorations)

    // Sync preview markers
    const threadInfos = this.threads.map((thread) => ({
      tid: thread.data.tid,
      resolved: thread.data.resolved,
    }))
    syncPreviewMarkers(this, this.ctx, this.anchors, threadInfos)
  }

  private async patchThread(thread: CommentThreadRecord, patch: Partial<CommentThreadData>) {
    try {
      const updated = await patchThreadRecord(this.ctx, thread, patch)
      this.threads = this.threads.map((item) => item.id === thread.id ? updated : item)
      this.recomputeAnchors()
      this.sortThreads()
      this.syncDecorations()
      this.render()
    } catch (error) {
      console.error('[comments] update thread failed', error)
      this.ctx.toast('error', 'Failed to update comment thread')
    }
  }

  private setPaneActive(active: boolean) {
    if (this.paneActive === active) return
    this.paneActive = active
    if (!active) this.activeThreadId = null
    this.syncDecorations()
    this.render()
  }

  private async loadSettings() {
    try {
      const value = await this.ctx.kv.get('comments:settings') as any
      const settings = value?.value && typeof value.value === 'object' ? value.value : value
      this.alwaysHighlight = Boolean(settings?.alwaysHighlight)
    } catch (error) {
      console.error('[comments] failed to load settings', error)
    }
  }

  private createComment(body: string, now: string): CommentItem {
    const user = this.currentUser()
    return {
      cid: createId('comment'),
      body,
      tags: [],
      authorId: user.id,
      authorName: user.name,
      createdAt: now,
    }
  }

  private currentUser(): { id?: string; name?: string } {
    const id = typeof this.ctx.user?.id === 'string' ? this.ctx.user.id.trim() : ''
    const name = typeof this.ctx.user?.name === 'string' ? this.ctx.user.name.trim() : ''
    return {
      id: id || undefined,
      name: name || 'User',
    }
  }

  private recomputeAnchors() {
    const anchors: Record<string, ResolvedAnchor> = {}
    for (const thread of this.threads) {
      const resolved = resolveAnchor(
        this.ctx,
        thread.data.anchorText,
        thread.data.anchorPrefix,
        thread.data.anchorSuffix,
        thread.data.anchorRange,
        thread.data.anchorOffset,
      )
      if (!resolved.anchored && thread.data.anchorRange) {
        anchors[thread.data.tid] = {
          ...resolved,
          anchorRange: thread.data.anchorRange,
        }
      } else {
        anchors[thread.data.tid] = resolved
      }
    }
    this.anchors = anchors
  }

  private sortThreads() {
    this.threads = [...this.threads].sort((a, b) => {
      const ao = this.anchors[a.data.tid]?.order ?? Number.MAX_SAFE_INTEGER
      const bo = this.anchors[b.data.tid]?.order ?? Number.MAX_SAFE_INTEGER
      if (ao !== bo) return ao - bo
      return a.data.createdAt.localeCompare(b.data.createdAt)
    })
  }

  private filteredThreads(): CommentThreadRecord[] {
    const search = this.search.trim().toLowerCase()
    const tag = this.tagFilter.trim().toLowerCase()
    return this.threads.filter((thread) => {
      if (thread.data.resolved && !this.showResolved) return false
      if (tag && !thread.data.tags.some((item) => item.toLowerCase().includes(tag))) return false
      if (!search) return true
      const haystack = [
        thread.data.anchorText,
        thread.data.tags.join(' '),
        ...thread.data.comments.map((comment) => `${comment.body} ${comment.authorName || ''} ${comment.tags.join(' ')}`),
      ].join(' ').toLowerCase()
      return haystack.includes(search)
    })
  }

  private render() {
    this.panel?.render()
  }
}

function uniqueRanges(ranges: EditorRange[]): EditorRange[] {
  const seen = new Set<string>()
  const out: EditorRange[] = []
  for (const range of ranges) {
    const key = [
      range.startLineNumber,
      range.startColumn,
      range.endLineNumber,
      range.endColumn,
    ].join(':')
    if (seen.has(key)) continue
    seen.add(key)
    out.push(range)
  }
  return out
}

function parseTags(value: string): string[] {
  return Array.from(new Set(value
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean)))
}
