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
  private decorationByLine: Map<number, string[]> = new Map()
  private glyphClickIndex: Map<number, number> = new Map() // Track current thread index for each line
  private syncDecorationsTimer: number | null = null // For debouncing syncDecorations on content changes
  private renderTimer: number | null = null // For debouncing render on search/filter changes

  constructor(private readonly ctx: DocumentEditorContext) {
    // Expose controller globally so PreviewPane can detect it
    (window as any).__COMMENTS_CONTROLLER__ = this
  }

  async load() {
    console.log('[comments] load() method called - plugin is loading')
    this.loading = true
    this.render()
    try {
      await this.loadSettings()
      this.threads = await listThreads(this.ctx)
      this.recomputeAnchors()
      console.log('[comments] loaded', this.threads.length, 'threads')
    } catch (error) {
      console.error('[comments] failed to load threads', error)
      this.ctx.toast('error', 'Failed to load comments')
    } finally {
      this.loading = false
      this.syncDecorations()
      this.render()
      // Ensure preview markers are synced
      console.log('[comments] syncing preview markers after load')
      const threadInfos = this.threads.map((thread) => ({
        tid: thread.data.tid,
        resolved: thread.data.resolved,
      }))
      syncPreviewMarkers(this, this.ctx, this.anchors, threadInfos, false)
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
      console.log('[comments] content change detected')
      // Recompute anchors immediately so we have correct line numbers
      this.recomputeAnchors()
      this.sortThreads()
      
      // Don't re-apply preview markers during editing to avoid flickering
      // They will be re-applied after the debounce period
      
      // Debounce the full decoration sync (includes preview markers)
      if (this.syncDecorationsTimer) {
        clearTimeout(this.syncDecorationsTimer)
        console.log('[comments] cleared previous debounce timer')
      }
      this.syncDecorationsTimer = setTimeout(() => {
        console.log('[comments] debounce timer fired, syncing decorations')
        this.syncDecorations(false)
        this.render()
        this.syncDecorationsTimer = null
      }, 300) as unknown as number // 300ms debounce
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
      const tids = this.decorationByLine.get(lineNumber) || []
      console.log('[comments] thread IDs for line:', tids)

      if (tids.length === 0) {
        console.log('[comments] no threads found for line', lineNumber)
        return
      }

      // Get current index for this line
      let currentIndex = this.glyphClickIndex.get(lineNumber) || 0

      // Check if the currently active thread is on this line
      const activeTid = this.activeThreadId
      const activeIndex = activeTid ? tids.indexOf(activeTid) : -1

      if (activeIndex >= 0 && activeIndex === currentIndex) {
        // If clicking the same thread again, cycle to next
        const nextIndex = (currentIndex + 1) % tids.length
        this.glyphClickIndex.set(lineNumber, nextIndex)
        console.log('[comments] cycling to next thread index:', nextIndex, 'of', tids.length)
        
        // If we've cycled back to the start, deselect
        if (nextIndex === 0 && tids.length > 1) {
          console.log('[comments] cycled through all threads, deselecting')
          this.activeThreadId = null
          this.syncDecorations()
          this.render()
          return
        }
        currentIndex = nextIndex
      } else if (activeIndex >= 0) {
        // If a different thread on this line is active, jump to it
        currentIndex = activeIndex
        console.log('[comments] jumping to active thread index:', currentIndex)
      } else {
        // No active thread on this line, start from first
        currentIndex = 0
        console.log('[comments] starting from first thread index:', currentIndex)
      }

      const tid = tids[currentIndex]
      console.log('[comments] selected thread:', tid)

      // Open the Comments pane if it's not already active
      if (!this.paneActive) {
        console.log('[comments] pane not active, opening comments pane')
        // Use the panel registration to open the pane (using type assertion since SDK types are outdated)
        ;(this.panelRegistration as any)?.open()
      }
      this.setActiveThread(tid)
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
    // Clean up global controller reference
    (window as any).__COMMENTS_CONTROLLER__ = null
    
    this.decorationDisposer?.()
    this.decorationDisposer = null
    this.hiddenRangeDisposer?.()
    this.hiddenRangeDisposer = null
    cleanupPreviewMarkers()
    // Clear debounce timer if pending
    if (this.syncDecorationsTimer) {
      clearTimeout(this.syncDecorationsTimer)
      this.syncDecorationsTimer = null
    }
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
    // Don't render immediately - let the user type without losing focus
    // Only update the thread list after they stop typing for 1 second
    if (this.renderTimer) {
      clearTimeout(this.renderTimer)
    }
    this.renderTimer = setTimeout(() => {
      this.render()
      this.renderTimer = null
    }, 1000) as unknown as number
  }

  setTagFilter(value: string) {
    this.tagFilter = value
    // Don't render immediately - let the user type without losing focus
    // Only update the thread list after they stop typing for 1 second
    if (this.renderTimer) {
      clearTimeout(this.renderTimer)
    }
    this.renderTimer = setTimeout(() => {
      this.render()
      this.renderTimer = null
    }, 1000) as unknown as number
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
      
      // Dispatch event to notify PreviewPane to re-sync markers
      try {
        window.dispatchEvent(new CustomEvent('comments:updated', { detail: { documentId: this.ctx.document.id } }))
      } catch (e) {
        console.log('[comments] failed to dispatch comments:updated event', e)
      }
      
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
      
      // Dispatch event to notify PreviewPane to re-sync markers
      try {
        window.dispatchEvent(new CustomEvent('comments:updated', { detail: { documentId: this.ctx.document.id } }))
      } catch (e) {
        console.log('[comments] failed to dispatch comments:updated event', e)
      }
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
    
    // Dispatch event to notify PreviewPane to re-sync markers
    try {
      window.dispatchEvent(new CustomEvent('comments:updated', { detail: { documentId: this.ctx.document.id } }))
    } catch (e) {
      console.log('[comments] failed to dispatch comments:updated event', e)
    }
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

  syncDecorations(skipClear: boolean = false) {
    this.decorationDisposer?.()
    this.hiddenRangeDisposer?.()
    this.decorationByLine.clear()

    const visible = this.filteredThreads()
    const highlightedThreadId = this.paneActive ? this.activeThreadId : null
    const hiddenRanges = this.threads
      .map((thread) => this.anchors[thread.data.tid]?.hiddenRange)
      .filter((range): range is EditorRange => Boolean(range))
    
    // First pass: collect all thread IDs for each line and group by line
    const lineThreadIds = new Map<number, string[]>()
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

      // Collect thread ID for this line
      if (!lineThreadIds.has(range.startLineNumber)) {
        lineThreadIds.set(range.startLineNumber, [])
      }
      lineThreadIds.get(range.startLineNumber)!.push(thread.data.tid)

      const active = highlightedThreadId === thread.data.tid
      const shouldHighlight = this.alwaysHighlight || active

      // We'll update the glyph classes after we know the count per line
      const baseGlyphClass = thread.data.resolved ? 'comments-glyph-resolved' : 'comments-glyph'
      
      // Add a unique class for each thread to help with identification
      const threadSpecificClass = `comments-glyph-${thread.data.tid}`

      items.push({
        id: thread.data.tid,
        range,
        className: [
          'comments-decoration',
          active ? 'comments-decoration-active' : '',
          thread.data.resolved ? 'comments-decoration-resolved' : '',
          !anchor.anchored ? 'comments-decoration-missing' : '',
          threadSpecificClass,
        ].filter(Boolean).join(' '),
        glyphMarginClassName: baseGlyphClass,
        hoverMessage: thread.data.resolved
          ? '<a href="#" class="comments-decoration-link" data-tid="' + thread.data.tid + '">Open comment thread</a>'
          : '<a href="#" class="comments-decoration-link" data-tid="' + thread.data.tid + '">Open comment thread</a>',
      })
      return items
    })

    // Second pass: populate decorationByLine map with all thread IDs for each line
    console.log('[comments] lineThreadIds BEFORE copy to decorationByLine:')
    lineThreadIds.forEach((tids, line) => {
      console.log('[comments]   line', line, ':', tids, 'type:', Array.isArray(tids) ? 'array' : typeof tids, 'length:', tids.length)
    })
    
    lineThreadIds.forEach((tids, line) => {
      console.log('[comments] setting decorationByLine for line', line, 'with array of length:', tids.length, 'value:', tids)
      this.decorationByLine.set(line, tids)
      console.log('[comments] decorationByLine.get(', line, ') =', this.decorationByLine.get(line), 'is array:', Array.isArray(this.decorationByLine.get(line)))
    })
    
    // Debug: verify decorationByLine has correct data
    console.log('[comments] decorationByLine final state:')
    this.decorationByLine.forEach((tids, line) => {
      console.log('[comments]   line', line, ':', tids, 'is array:', Array.isArray(tids), 'length:', Array.isArray(tids) ? tids.length : 'N/A')
    })

    // Use only the original decorations - one per thread, but Monaco will only show one glyph per line
    const allDecorations = decorations

    this.hiddenRangeDisposer = this.ctx.editor.setHiddenRanges(
      'comments:hidden-source',
      uniqueRanges(hiddenRanges).map((range) => ({ range })),
    )
    this.decorationDisposer = this.ctx.editor.setDecorations('comments', allDecorations)

    // Sync preview markers
    const threadInfos = this.threads.map((thread) => ({
      tid: thread.data.tid,
      resolved: thread.data.resolved,
    }))
    syncPreviewMarkers(this, this.ctx, this.anchors, threadInfos, skipClear)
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
