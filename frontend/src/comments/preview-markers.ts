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

  const container = document.querySelector('.markdown-preview') as HTMLElement | null
  if (!container) {
    console.log('[comments] preview container not found')
    return
  }

  // Only clear existing markers if not skipping clear
  if (!skipClear) {
    const markedElements = container.querySelectorAll('[data-comment-line]')
    markedElements.forEach((el) => {
      el.removeAttribute('data-comment-line')
      el.removeAttribute('data-comment-tid')
      el.removeAttribute('data-comment-type')
    })
    container.removeAttribute('data-has-comment-markers')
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
      const markedElements = container.querySelectorAll('[data-comment-line]')
      markedElements.forEach((el) => {
        el.removeAttribute('data-comment-line')
        el.removeAttribute('data-comment-tids')
        el.removeAttribute('data-comment-type')
        el.removeAttribute('data-comment-count')
      })
      container.removeAttribute('data-has-comment-markers')
    }
    return
  }

  console.log('[comments] marking preview lines:', Array.from(anchorLines.keys()))

  // If skipping clear, remove stale markers (lines that no longer have comments)
  if (skipClear) {
    const markedElements = container.querySelectorAll('[data-comment-line]')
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
    const elements = Array.from(container.querySelectorAll(selector))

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
  container.setAttribute('data-has-comment-markers', 'true')

  // Install click handler if not already installed
  if (!clickHandlerInstalled) {
    installPreviewClickHandler(ctx)
  }
}

/**
 * Install click handler for preview markers
 */
function installPreviewClickHandler(ctx: DocumentEditorContext) {
  clickHandlerInstalled = true
  const container = document.querySelector('.markdown-preview') as HTMLElement | null
  if (!container) {
    console.log('[comments] no preview container for click handler')
    return
  }

  // Track which thread is currently active for each line
  const lineThreadIndex = new Map<number, number>()

  console.log('[comments] installing preview click handler')
  container.addEventListener('click', (e) => {
    const target = e.target as HTMLElement
    const markerEl = target.closest('[data-comment-tids]') as HTMLElement | null
    console.log('[comments] click target:', target.tagName, 'markerEl:', markerEl)
    if (!markerEl) return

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
    
    // Set the active thread
    if (controllerRef) {
      console.log('[comments] calling setActiveThread:', tid)
      controllerRef.setActiveThread(tid)
    } else {
      console.log('[comments] no controllerRef to set active thread')
    }
  })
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
