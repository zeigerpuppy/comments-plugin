import type { DocumentEditorContext, EditorRange, ResolvedAnchor } from './types'
import type { CommentsController } from './controller'

// Store reference to controller for click handlers
let clickHandlerInstalled = false
let controllerRef: CommentsController | null = null

/**
 * Sync preview markers with comment anchor positions.
 * For preview pane, we inject data attributes that CSS can use to show markers.
 * @param skipClear - If true, keep existing markers visible (used during debounce)
 */
export function syncPreviewMarkers(
  controller: CommentsController,
  ctx: DocumentEditorContext,
  anchors: Record<string, ResolvedAnchor>,
  threads: Array<{ tid: string; resolved: boolean }>,
  skipClear: boolean = false,
) {
  // Store controller reference for click handler
  controllerRef = controller

  // Check if PreviewPane is handling markers (Preview Only mode)
  // If so, skip adding our own markers to avoid duplicates
  const previewPaneHandlingMarkers = document.querySelector('[data-has-preview-pane-markers]')
  if (previewPaneHandlingMarkers) {
    console.log('[comments] PreviewPane is handling markers, skipping')
    return
  }

  // Find the preview container - look for elements with data-sourcepos (markdown preview)
  const container = document.querySelector('.markdown-preview') as HTMLElement | null
  console.log('[comments] syncPreviewMarkers called, .markdown-preview container found:', !!container)
  
  // If .markdown-preview not found, try to find any container with data-sourcepos elements
  const sourceposElement = document.querySelector('[data-sourcepos]')
  console.log('[comments] [data-sourcepos] element found:', !!sourceposElement)
  
  if (!container && !sourceposElement) {
    console.log('[comments] preview container not found')
    return
  }
  
  // Use the container with data-sourcepos elements, or fall back to .markdown-preview
  const actualContainer = container || (sourceposElement?.closest('[class*="preview"], [class*="pane"]') as HTMLElement | null)
  console.log('[comments] using container:', !!actualContainer)
  
  if (!actualContainer) {
    console.log('[comments] could not determine preview container')
    return
  }

  // Only clear existing markers if not skipping clear
  if (!skipClear) {
    const markedElements = actualContainer.querySelectorAll('[data-comment-line]')
    markedElements.forEach((el) => {
      el.removeAttribute('data-comment-line')
      el.removeAttribute('data-comment-tids')
      el.removeAttribute('data-comment-type')
      el.removeAttribute('data-comment-count')
    })
    actualContainer.removeAttribute('data-has-comment-markers')
  }

  // Collect all anchor lines
  const anchorLines = new Map<number, Array<{ tid: string; resolved: boolean; anchored: boolean }>>()

  for (const [tid, anchor] of Object.entries(anchors)) {
    const thread = threads.find((t) => t.tid === tid)
    if (!thread || !anchor.anchorRange) continue

    const line = anchor.anchorRange.startLineNumber
    if (!anchorLines.has(line)) {
      anchorLines.set(line, [])
    }
    anchorLines.get(line)!.push({
      tid,
      resolved: thread.resolved,
      anchored: anchor.anchored,
    })
  }

  if (anchorLines.size === 0) {
    console.log('[comments] no anchor lines to mark')
    // If no anchors and not skipping clear, remove all markers
    if (!skipClear) {
      const markedElements = actualContainer.querySelectorAll('[data-comment-line]')
      markedElements.forEach((el) => {
        el.removeAttribute('data-comment-line')
        el.removeAttribute('data-comment-tids')
        el.removeAttribute('data-comment-type')
        el.removeAttribute('data-comment-count')
      })
      actualContainer.removeAttribute('data-has-comment-markers')
    }
    return
  }

  console.log('[comments] marking preview lines:', Array.from(anchorLines.keys()))

  // If skipping clear, remove stale markers (lines that no longer have comments)
  if (skipClear) {
    const markedElements = actualContainer.querySelectorAll('[data-comment-line]')
    markedElements.forEach((el) => {
      const line = parseInt(el.getAttribute('data-comment-line') || '0', 10)
      if (!anchorLines.has(line)) {
        // This line no longer has comments, remove the marker
        el.removeAttribute('data-comment-line')
        el.removeAttribute('data-comment-tids')
        el.removeAttribute('data-comment-type')
        el.removeAttribute('data-comment-count')
      }
    })
  }

  // Add data attributes to elements with matching data-sourcepos
  for (const [line, threadInfos] of anchorLines.entries()) {
    // Find element with data-sourcepos starting with this line
    const selector = `[data-sourcepos^="${line}:"], [data-sourcepos*=" ${line}:"]`
    const elements = Array.from(actualContainer.querySelectorAll(selector))

    if (elements.length === 0) {
      console.log(`[comments] no element found for line ${line}`)
      continue
    }

    for (const el of elements) {
      const sourcepos = el.getAttribute('data-sourcepos') || ''
      const match = /^(\d+):\d+/.exec(sourcepos)
      if (!match || parseInt(match[1], 10) !== line) continue

      // Add data attribute for CSS to style
      el.setAttribute('data-comment-line', String(line))
      el.setAttribute('data-comment-tids', threadInfos.map(t => t.tid).join(','))
      el.setAttribute('data-comment-count', String(threadInfos.length))
      
      // Determine marker type based on threads (prioritize active > unlinked > resolved)
      let markerType = 'resolved'
      if (threadInfos.some(t => !t.resolved && t.anchored)) {
        markerType = 'active'
      } else if (threadInfos.some(t => !t.anchored)) {
        markerType = 'unlinked'
      }
      el.setAttribute('data-comment-type', markerType)
      
      // Set cursor and store thread count for UI
      ;(el as HTMLElement).style.cursor = 'pointer'
      console.log(`[comments] marked element for line ${line} with ${threadInfos.length} comment(s), type ${markerType}`)
      break // Only mark one element per line (but it now contains all thread info)
    }
  }

  // Signal that there are comment markers
  actualContainer.setAttribute('data-has-comment-markers', 'true')

  // Install click handler if not already installed
  if (!clickHandlerInstalled) {
    installPreviewClickHandler(ctx, actualContainer)
  }
}

/**
 * Install click handler for preview markers
 */
function installPreviewClickHandler(ctx: DocumentEditorContext, container: HTMLElement) {
  clickHandlerInstalled = true
  if (!container) {
    console.log('[comments] no preview container for click handler')
    return
  }

  // Track which thread is currently active for each line
  const lineThreadIndex = new Map<number, number>()
  // Track inline comment popups to close them when clicking elsewhere
  const activePopups: Map<number, HTMLElement> = new Map()

  console.log('[comments] installing preview click handler')
  container.addEventListener('click', (e) => {
    const target = e.target as HTMLElement
    const markerEl = target.closest('[data-comment-tids]') as HTMLElement | null
    console.log('[comments] click target:', target.tagName, 'markerEl:', markerEl)
    
    // Close any open popups when clicking outside
    if (!markerEl) {
      activePopups.forEach((popup) => popup.remove())
      activePopups.clear()
      return
    }

    // Check if click is on the marker area (left side of the element)
    const rect = markerEl.getBoundingClientRect()
    const clickX = e.clientX - rect.left
    const markerWidth = 20 // Approximate width of the marker area
    console.log('[comments] clickX:', clickX, 'markerWidth:', markerWidth)

    // Only trigger if click is on the marker (left side)
    if (clickX > markerWidth) {
      console.log('[comments] click not on marker area, ignoring')
      return
    }

    const line = parseInt(markerEl.getAttribute('data-comment-line') || '0', 10)
    const tids = (markerEl.getAttribute('data-comment-tids') || '').split(',').filter(Boolean)
    const count = parseInt(markerEl.getAttribute('data-comment-count') || '1', 10)

    console.log('[comments] preview marker clicked, line:', line, 'tids:', tids, 'count:', count)

    if (tids.length === 0) return

    // Get current index for this line
    let currentIndex = lineThreadIndex.get(line) || 0

    // If clicking the same line again, cycle to next thread
    if (tids.length > 1) {
      currentIndex = (currentIndex + 1) % tids.length
      lineThreadIndex.set(line, currentIndex)
    }

    const tid = tids[currentIndex]
    console.log('[comments] selecting thread:', tid, 'index:', currentIndex, 'of', tids.length)

    // Check if Comments pane is available (paneActive flag)
    const paneAvailable = controllerRef && (controllerRef as any).paneActive === true

    if (!paneAvailable) {
      // Preview Only mode: show comments inline
      console.log('[comments] Preview Only mode: showing inline comments')
      
      // Close any existing popup for this line
      const existingPopup = activePopups.get(line)
      if (existingPopup) {
        existingPopup.remove()
        activePopups.delete(line)
        return
      }
      
      // Show inline comment popup
      showInlineComments(markerEl, tid, controllerRef)
      activePopups.set(line, markerEl.parentElement?.querySelector('.comments-inline-popup') as HTMLElement || markerEl)
    } else {
      // Normal mode: set active thread to open Comments pane
      console.log('[comments] Normal mode: calling setActiveThread')
      if (controllerRef) {
        controllerRef.setActiveThread(tid)
      }
    }
  })
}

/**
 * Show inline comments popup in Preview Only mode
 */
function showInlineComments(markerEl: HTMLElement, tid: string, controllerRef: CommentsController | null) {
  if (!controllerRef) return
  
  // Get all threads for this line
  const tidsStr = markerEl.getAttribute('data-comment-tids') || ''
  const tids = tidsStr.split(',').filter(Boolean)
  
  // Collect all comment data from all threads on this line
  const allComments: Array<{ body: string; resolved: boolean; threadId: string; isReply: boolean }> = []
  
  tids.forEach(threadId => {
    const thread = (controllerRef as any).threads?.find((t: any) => t.data.tid === threadId)
    if (thread && thread.data.comments) {
      thread.data.comments.forEach((comment: any, index: number) => {
        // First comment is the main comment, rest are replies
        allComments.push({
          body: comment.body || '',
          resolved: thread.data.resolved,
          threadId: threadId,
          isReply: index > 0
        })
      })
    }
  })
  
  if (allComments.length === 0) {
    console.log('[comments] no comments found for this line')
    return
  }
  
  // Create popup container
  const popup = document.createElement('div')
  popup.className = 'comments-inline-popup'
  popup.style.cssText = `
    position: absolute;
    left: 25px;
    top: 0;
    background: var(--background, #fff);
    border: 1px solid var(--border, rgba(120, 120, 120, .28));
    border-radius: 6px;
    padding: 12px;
    max-width: 350px;
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
    z-index: 1000;
  `
  
  // Add close button
  const closeButton = document.createElement('button')
  closeButton.className = 'comments-inline-close'
  closeButton.textContent = '×'
  closeButton.style.cssText = `
    position: absolute;
    top: 4px;
    right: 6px;
    width: 20px;
    height: 20px;
    border: none;
    background: transparent;
    font-size: 18px;
    line-height: 1;
    cursor: pointer;
    color: var(--muted-foreground, #6b7280);
    padding: 0;
    display: flex;
    align-items: center;
    justify-content: center;
  `
  closeButton.addEventListener('click', (e) => {
    e.stopPropagation()
    popup.remove()
  })
  popup.appendChild(closeButton)
  
  // Add header if multiple threads
  if (tids.length > 1) {
    const header = document.createElement('div')
    header.style.cssText = `
      font-size: 11px;
      color: var(--muted-foreground, #6b7280);
      margin-bottom: 8px;
      font-weight: 500;
    `
    header.textContent = `${tids.length} comment thread${tids.length > 1 ? 's' : ''}`
    popup.appendChild(header)
  }
  
  // Add all comments with proper indentation for replies
  let currentThreadId: string | null = null
  allComments.forEach((comment, index) => {
    const commentEl = document.createElement('div')
    commentEl.className = 'comments-inline-comment'
    
    // Add left border for replies to show hierarchy
    const hasLeftBorder = comment.isReply
    commentEl.style.cssText = `
      margin-bottom: ${index < allComments.length - 1 ? '10px' : '0'};
      padding-bottom: ${index < allComments.length - 1 ? '10px' : '0'};
      ${index < allComments.length - 1 ? 'border-bottom: 1px solid var(--border, rgba(120, 120, 120, .16));' : ''}
      ${hasLeftBorder ? 'border-left: 3px solid var(--border, rgba(120, 120, 120, .22)); padding-left: 8px;' : ''}
      ${comment.isReply ? 'margin-left: 8px;' : ''}
    `
    
    // Comment body
    const body = document.createElement('div')
    body.className = 'comments-inline-body'
    body.style.cssText = `
      font-size: 12px;
      line-height: 1.4;
      color: var(--foreground, #111827);
      word-break: break-word;
    `
    body.textContent = comment.body || '(empty comment)'
    commentEl.appendChild(body)
    
    // Resolved badge if applicable (only for main comments)
    if (comment.resolved && !comment.isReply) {
      const resolvedBadge = document.createElement('div')
      resolvedBadge.className = 'comments-inline-resolved'
      resolvedBadge.textContent = 'Resolved'
      resolvedBadge.style.cssText = `
        display: inline-block;
        font-size: 10px;
        color: var(--muted-foreground, #6b7280);
        background: var(--muted, #f3f4f6);
        padding: 2px 6px;
        border-radius: 999px;
        margin-top: 4px;
      `
      commentEl.appendChild(resolvedBadge)
    }
    
    popup.appendChild(commentEl)
  })
  
  // Position popup near the marker
  const parent = markerEl.parentElement
  if (parent) {
    parent.style.position = 'relative'
    parent.appendChild(popup)
  }
}

/**
 * Clean up preview markers
 */
export function cleanupPreviewMarkers() {
  const container = document.querySelector('.markdown-preview') as HTMLElement | null
  if (!container) return

  const existingMarkers = container.querySelectorAll('.comments-preview-marker')
  existingMarkers.forEach((marker) => marker.remove())
  container.classList.remove('comments-has-markers')
}
