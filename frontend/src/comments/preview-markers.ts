import type { DocumentEditorContext, EditorRange, ResolvedAnchor } from './types'

/**
 * Sync preview markers with comment anchor positions.
 * For preview pane, we inject data attributes that CSS can use to show markers.
 */
export function syncPreviewMarkers(
  ctx: DocumentEditorContext,
  anchors: Record<string, ResolvedAnchor>,
  threads: Array<{ tid: string; resolved: boolean }>,
) {
  const container = document.querySelector('.markdown-preview') as HTMLElement | null
  if (!container) {
    console.log('[comments] preview container not found')
    return
  }

  // Clear existing marker attributes
  const markedElements = container.querySelectorAll('[data-comment-line]')
  markedElements.forEach((el) => el.removeAttribute('data-comment-line'))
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
      console.log(`[comments] marked element for line ${line} with type ${markerType}`)
      break // Only mark one element per line
    }
  }

  // Signal that there are comment markers
  container.setAttribute('data-has-comment-markers', 'true')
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
