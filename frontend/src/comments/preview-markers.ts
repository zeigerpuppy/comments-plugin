import type { DocumentEditorContext, EditorRange, ResolvedAnchor } from './types'
import type { CommentsController } from './controller'

// Store reference to controller for click handlers
let clickHandlerInstalled = false
let controllerRef: CommentsController | null = null

/**
 * Sync preview markers with comment anchor positions.
 * For preview pane, we inject data attributes that CSS can use to show markers.
 */
export function syncPreviewMarkers(
  controller: CommentsController,
  ctx: DocumentEditorContext,
  anchors: Record<string, ResolvedAnchor>,
  threads: Array<{ tid: string; resolved: boolean }>,
) {
  // Store controller reference for click handler
  controllerRef = controller
  
  const container = document.querySelector('.markdown-preview') as HTMLElement | null
  if (!container) {
    console.log('[comments] preview container not found')
    return
  }

  // Clear existing marker attributes
  const markedElements = container.querySelectorAll('[data-comment-line]')
  markedElements.forEach((el) => {
    el.removeAttribute('data-comment-line')
    el.removeAttribute('data-comment-tid')
    el.removeAttribute('data-comment-type')
  })
  container.removeAttribute('data-has-comment-markers')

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
    return
  }

  console.log('[comments] marking preview lines:', Array.from(anchorLines.keys()))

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
      const firstThread = threadInfos[0]
      let markerType = 'active'
      if (firstThread?.resolved) {
        markerType = 'resolved'
      } else if (firstThread && !firstThread.anchored) {
        markerType = 'unlinked'
      }

      el.setAttribute('data-comment-line', String(line))
      el.setAttribute('data-comment-type', markerType)
      // Store thread ID for click handler
      if (firstThread) {
        el.setAttribute('data-comment-tid', firstThread.tid)
      }
      ;(el as HTMLElement).style.cursor = 'pointer'
      console.log(`[comments] marked element for line ${line} with type ${markerType}`)
      break // Only mark one element per line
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

  console.log('[comments] installing preview click handler')
  container.addEventListener('click', (e) => {
    const target = e.target as HTMLElement
    const markerEl = target.closest('[data-comment-tid]') as HTMLElement | null
    console.log('[comments] click target:', target.tagName, 'markerEl:', markerEl)
    if (!markerEl) return

    // Check if click is on the marker area (left side of the element)
    const rect = markerEl.getBoundingClientRect()
    const clickX = e.clientX - rect.left
    const markerWidth = 20 // Approximate width of the marker area
    console.log('[comments] clickX:', clickX, 'markerWidth:', markerWidth)
    
    // Only trigger if click is on the marker (left side) or if the markerEl has the data-comment-tid
    // For now, we'll check if the click is within the marker area (left 20px)
    if (clickX > markerWidth) {
      console.log('[comments] click not on marker area, ignoring')
      return
    }

    const tid = markerEl.getAttribute('data-comment-tid')
    console.log('[comments] preview marker clicked, thread ID:', tid)
    if (tid) {
      // Open the Comments pane if it's not already active
      console.log('[comments] controllerRef:', controllerRef)
      console.log('[comments] paneActive:', controllerRef ? controllerRef['paneActive'] : 'no controller')
      if (controllerRef && !controllerRef['paneActive']) {
        console.log('[comments] trying to open comments pane')
        const panes: any = ctx.documentPanes
        console.log('[comments] documentPanes:', panes)
        const paneRegistrations: any = panes.paneRegistrations
        console.log('[comments] paneRegistrations:', paneRegistrations)
        const commentsPane: any = paneRegistrations?.get?.('comments')
        console.log('[comments] comments pane registration:', commentsPane)
        if (commentsPane && typeof commentsPane.open === 'function') {
          console.log('[comments] calling open() on comments pane')
          commentsPane.open()
        } else {
          console.log('[comments] comments pane registration not found or open() not available')
        }
      }
      // Set the active thread using the controller
      if (controllerRef) {
        console.log('[comments] calling setActiveThread:', tid)
        controllerRef.setActiveThread(tid)
      } else {
        console.log('[comments] no controllerRef to set active thread')
      }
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
