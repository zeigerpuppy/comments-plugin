import type { CommentsController } from './controller'
import type { CommentThreadRecord } from './types'

export class CommentsPanel {
  private disposed = false

  constructor(
    private readonly container: HTMLElement,
    private readonly controller: CommentsController,
  ) {}

  render() {
    if (this.disposed) return
    const state = this.controller.getState()
    
    // Store focus state before re-rendering
    const activeElement = document.activeElement as HTMLElement | null
    const wasSearchFocused = activeElement && this.container.contains(activeElement)
    
    this.container.replaceChildren()
    this.container.classList.add('comments-panel')

    const root = h('div', 'comments-root')
    root.append(
      this.renderToolbar(),
      state.composerOpen ? this.renderComposer() : document.createDocumentFragment(),
      state.filtersOpen ? this.renderFilters() : document.createDocumentFragment(),
      this.renderThreadList(state.visibleThreads),
    )
    this.container.append(root)
    
    // Restore focus to search input if it was focused before
    if (wasSearchFocused && state.filtersOpen) {
      const searchInput = this.container.querySelector('.comments-filters input[type="text"]') as HTMLInputElement | null
      if (searchInput) {
        searchInput.focus()
      }
    }
  }

  dispose() {
    this.disposed = true
    this.container.replaceChildren()
  }

  private renderToolbar(): HTMLElement {
    const state = this.controller.getState()
    const wrap = h('div', 'comments-toolbar')
    const summary = h(
      'div',
      'comments-summary',
      `${state.visibleThreads.length} thread${state.visibleThreads.length === 1 ? '' : 's'}`,
    )
    const actions = h('div', 'comments-toolbar-actions')
    const filterButton = h(
      'button',
      `comments-icon-button${state.filtersOpen ? ' is-active' : ''}`,
    ) as HTMLButtonElement
    filterButton.type = 'button'
    filterButton.title = 'Search and filter comments'
    filterButton.addEventListener('click', () => this.controller.toggleFilters())
    const button = h(
      'button',
      'comments-button comments-primary',
      'New',
    ) as HTMLButtonElement
    button.type = 'button'
    button.disabled = state.readOnly || state.composerOpen
    button.addEventListener('click', () => this.controller.openComposer())
    actions.append(filterButton, button)
    wrap.append(summary, actions)
    return wrap
  }

  private renderComposer(): HTMLElement {
    const state = this.controller.getState()
    const wrap = h('section', 'comments-section comments-composer')
    const title = h('div', 'comments-section-title', 'New comment')
    const selection = h(
      'div',
      'comments-selection',
      state.selectionText
        ? `Selection: ${clip(state.selectionText, 120)}`
        : 'Cursor position',
    )
    const body = textarea('Write a comment', state.newThreadBody)
    body.disabled = state.readOnly
    body.addEventListener('input', () => {
      this.controller.setNewThreadBody(body.value)
      button.disabled = state.readOnly || !body.value.trim()
    })

    const tagInput = input('Tags', state.newThreadTags)
    tagInput.disabled = state.readOnly
    tagInput.addEventListener('input', () => this.controller.setNewThreadTags(tagInput.value))

    const button = h('button', 'comments-button comments-primary', 'Add') as HTMLButtonElement
    button.type = 'button'
    button.disabled = state.readOnly || !state.newThreadBody.trim()
    button.addEventListener('click', () => void this.controller.createThread())

    const actions = h('div', 'comments-actions comments-composer-actions')
    const cancel = h('button', 'comments-button', 'Cancel') as HTMLButtonElement
    cancel.type = 'button'
    cancel.addEventListener('click', () => this.controller.closeComposer())
    actions.append(cancel, button)

    wrap.append(title, selection, body, tagInput, actions)
    if (state.readOnly) {
      wrap.append(h('div', 'comments-muted', 'Read-only document'))
    }
    return wrap
  }

  private renderFilters(): HTMLElement {
    const state = this.controller.getState()
    const wrap = h('section', 'comments-filters')
    const fields = h('div', 'comments-filter-fields')
    const search = input('Search comments', state.search)
    search.addEventListener('input', () => this.controller.setSearch(search.value))

    const tag = input('Filter tag', state.tagFilter)
    tag.addEventListener('input', () => this.controller.setTagFilter(tag.value))
    fields.append(search, tag)

    const label = h('label', 'comments-check comments-resolved-toggle')
    const checkbox = document.createElement('input')
    checkbox.type = 'checkbox'
    checkbox.checked = state.showResolved
    checkbox.addEventListener('change', () => this.controller.setShowResolved(checkbox.checked))
    label.append(checkbox, document.createTextNode('Show resolved'))

    const alwaysLabel = h('label', 'comments-check')
    const always = document.createElement('input')
    always.type = 'checkbox'
    always.checked = state.alwaysHighlight
    always.addEventListener('change', () => void this.controller.setAlwaysHighlight(always.checked))
    alwaysLabel.append(always, document.createTextNode('Always highlight'))

    wrap.append(fields, label, alwaysLabel)
    return wrap
  }

  private renderThreadList(threads: CommentThreadRecord[]): HTMLElement {
    const state = this.controller.getState()
    const wrap = h('section', 'comments-thread-list')
    if (state.loading) {
      wrap.append(h('div', 'comments-empty', 'Loading comments...'))
      return wrap
    }
    if (!threads.length) {
      wrap.append(h('div', 'comments-empty', 'No comment threads'))
      return wrap
    }

    for (const thread of threads) {
      wrap.append(this.renderThread(thread))
    }
    return wrap
  }

  private renderThread(thread: CommentThreadRecord): HTMLElement {
    const state = this.controller.getState()
    const data = thread.data
    const active = state.activeThreadId === data.tid
    const wrap = h('article', `comments-thread${active ? ' is-active' : ''}${data.resolved ? ' is-resolved' : ''}`)
    const head = h('button', 'comments-thread-head') as HTMLButtonElement
    head.type = 'button'
    head.addEventListener('click', () => this.controller.setActiveThread(data.tid))

    const meta = h('div', 'comments-thread-meta')
    if (active && data.resolved) meta.append(h('span', 'comments-status', 'Resolved'))
    if (active && !state.anchors[data.tid]?.anchored) {
      meta.append(h('span', 'comments-anchor-missing', 'Unlinked'))
    }

    const first = data.comments[0]
    const selectedText = data.anchorText?.trim()
      ? h('div', 'comments-anchor-preview', data.anchorText.trim())
      : null
    const previewMeta = h(
      'div',
      'comments-preview-meta',
      first ? `${first.authorName || 'Unknown'} · ${formatDate(first.createdAt)}` : 'No comment',
    )
    const preview = h('div', 'comments-preview', first?.body || '(empty thread)')
    const tags = renderTags(data.tags)
    if (meta.childNodes.length) head.append(meta)
    head.append(...[selectedText, previewMeta, preview, tags].filter((item): item is HTMLElement => Boolean(item)))
    wrap.append(head)

    if (active) {
      wrap.append(this.renderThreadBody(thread))
    }
    return wrap
  }

  private renderThreadBody(thread: CommentThreadRecord): HTMLElement {
    const state = this.controller.getState()
    const body = h('div', 'comments-thread-body')

    const replies = thread.data.comments.slice(1)

    const resolve = actionButton(thread.data.resolved ? 'Reopen' : 'Resolve')
    resolve.disabled = state.readOnly
    resolve.addEventListener('click', () => void this.controller.toggleResolved(thread))

    const tags = actionButton(thread.data.tags.length ? 'Tags' : 'Add tags')
    tags.disabled = state.readOnly
    tags.addEventListener('click', () => this.controller.toggleTagEditor(thread.data.tid))

    if (replies.length) {
      const comments = h('div', 'comments-comments')
      for (const comment of replies) {
        const item = h('div', 'comments-comment')
        item.append(
          h('div', 'comments-comment-meta', `${comment.authorName || 'Unknown'} · ${formatDate(comment.createdAt)}`),
          h('div', 'comments-comment-body', comment.body),
          renderTags(comment.tags),
        )
        comments.append(item)
      }
      body.append(comments)
    }

    if (state.tagEditorsOpen[thread.data.tid]) {
      const tagEditor = input('Tags', thread.data.tags.join(', '))
      tagEditor.disabled = state.readOnly
      tagEditor.addEventListener('change', () => void this.controller.updateThreadTags(thread, tagEditor.value))
      body.append(tagEditor)
    }

    const replyWrap = h('div', 'comments-reply')
    const replyTitle = h('div', 'comments-reply-title', 'Add reply')
    const reply = textarea('Write a reply', state.replyDrafts[thread.data.tid] || '')
    reply.disabled = state.readOnly
    reply.addEventListener('input', () => {
      this.controller.setReplyDraft(thread.data.tid, reply.value)
      replyButton.disabled = state.readOnly || !reply.value.trim()
    })
    const replyActions = h('div', 'comments-actions comments-composer-actions')
    const replyButton = h('button', 'comments-button comments-primary', 'Send') as HTMLButtonElement
    replyButton.type = 'button'
    replyButton.disabled = state.readOnly || !(state.replyDrafts[thread.data.tid] || '').trim()
    replyButton.addEventListener('click', () => void this.controller.reply(thread))
    const threadActions = h('div', 'comments-thread-actions')
    threadActions.append(resolve, tags)
    replyActions.append(threadActions, replyButton)
    replyWrap.append(replyTitle, reply, replyActions)
    body.append(replyWrap)

    return body
  }
}

function h(tag: keyof HTMLElementTagNameMap, className: string, text?: string): HTMLElement {
  const el = document.createElement(tag)
  if (className) el.className = className
  if (text != null) el.textContent = text
  return el
}

function input(placeholder: string, value: string): HTMLInputElement {
  const el = document.createElement('input')
  el.className = 'comments-input'
  el.placeholder = placeholder
  el.value = value
  return el
}

function textarea(placeholder: string, value: string): HTMLTextAreaElement {
  const el = document.createElement('textarea')
  el.className = 'comments-textarea'
  el.placeholder = placeholder
  el.value = value
  return el
}

function actionButton(text: string): HTMLButtonElement {
  const el = h('button', 'comments-action', text) as HTMLButtonElement
  el.type = 'button'
  return el
}

function renderTags(tags: string[]): HTMLElement {
  const wrap = h('div', 'comments-tags')
  for (const tag of tags) wrap.append(h('span', 'comments-tag', tag))
  return wrap
}

function clip(value: string, max: number): string {
  const text = value.replace(/\s+/g, ' ').trim()
  return text.length > max ? `${text.slice(0, max - 1)}...` : text
}

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleString()
}
