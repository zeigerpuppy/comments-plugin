import type { DocumentEditorContext, EditorRange, ResolvedAnchor } from './types'

export function createId(prefix: string): string {
  const bytes = new Uint8Array(12)
  globalThis.crypto?.getRandomValues?.(bytes)
  const token = Array.from(bytes, (byte) => byte.toString(36).padStart(2, '0')).join('')
  const fallback = Math.random().toString(36).slice(2, 14)
  return `${prefix}_${token || fallback}`
}

export function createAnchorSnapshot(ctx: DocumentEditorContext): {
  ok: boolean
  anchorText?: string
  anchorPrefix?: string
  anchorSuffix?: string
  anchorRange?: EditorRange
  anchorOffset?: number
  resolved?: ResolvedAnchor
  reason?: string
} {
  if (ctx.document.readOnly) {
    return { ok: false, reason: 'Document is read-only' }
  }

  const selection = ctx.editor.getSelection()
  const anchorRange = selection
    ? rangeWithoutText(selection)
    : {
        startLineNumber: 1,
        startColumn: 1,
        endLineNumber: 1,
        endColumn: 1,
      }
  const anchorOffset = ctx.editor.getOffsetFromPosition({
    lineNumber: anchorRange.startLineNumber,
    column: anchorRange.startColumn,
  }) ?? undefined
  const endOffset = ctx.editor.getOffsetFromPosition({
    lineNumber: anchorRange.endLineNumber,
    column: anchorRange.endColumn,
  }) ?? anchorOffset
  const content = ctx.document.getContent()
  const anchorText = selection && !selection.isEmpty ? selection.text : undefined

  return {
    ok: true,
    anchorText,
    anchorPrefix: typeof anchorOffset === 'number' ? content.slice(Math.max(0, anchorOffset - 80), anchorOffset) : undefined,
    anchorSuffix: typeof endOffset === 'number' ? content.slice(endOffset, endOffset + 80) : undefined,
    anchorRange,
    anchorOffset,
    resolved: {
      anchorRange,
      hiddenRange: null,
      targetRange: anchorRange,
      anchored: true,
      order: typeof anchorOffset === 'number' ? anchorOffset : Number.MAX_SAFE_INTEGER,
    },
  }
}

export function resolveAnchor(
  ctx: DocumentEditorContext,
  anchorText?: string,
  anchorPrefix?: string,
  anchorSuffix?: string,
  anchorRange?: EditorRange,
  anchorOffset?: number,
): ResolvedAnchor {
  const content = ctx.document.getContent()
  return resolveSnapshotAnchor(ctx, content, anchorText, anchorPrefix, anchorSuffix, anchorRange, anchorOffset)
}

function resolveSnapshotAnchor(
  ctx: DocumentEditorContext,
  content: string,
  anchorText?: string,
  anchorPrefix?: string,
  anchorSuffix?: string,
  anchorRange?: EditorRange,
  anchorOffset?: number,
): ResolvedAnchor {
  const originalOffset = typeof anchorOffset === 'number'
    ? anchorOffset
    : anchorRange
      ? ctx.editor.getOffsetFromPosition({
          lineNumber: anchorRange.startLineNumber,
          column: anchorRange.startColumn,
        }) ?? undefined
      : undefined

  if (anchorRange && !anchorText) {
    return {
      anchorRange,
      hiddenRange: null,
      targetRange: anchorRange,
      anchored: true,
      order: originalOffset ?? Number.MAX_SAFE_INTEGER,
    }
  }

  if (anchorText) {
    const found = findBestTextMatch(content, anchorText, originalOffset ?? 0, anchorPrefix, anchorSuffix)
    if (found >= 0) {
      const range = ctx.editor.getRangeFromOffset(found, anchorText.length)
      return {
        anchorRange: range,
        hiddenRange: null,
        targetRange: range,
        anchored: Boolean(range),
        order: found,
      }
    }
    if (anchorRange && rangeText(ctx, content, anchorRange) === anchorText) {
      return {
        anchorRange,
        hiddenRange: null,
        targetRange: anchorRange,
        anchored: true,
        order: originalOffset ?? Number.MAX_SAFE_INTEGER,
      }
    }
  }

  return {
    anchorRange: anchorRange ?? null,
    hiddenRange: null,
    targetRange: null,
    anchored: false,
    order: originalOffset ?? Number.MAX_SAFE_INTEGER,
  }
}

function rangeWithoutText(range: EditorRange): EditorRange {
  return {
    startLineNumber: range.startLineNumber,
    startColumn: range.startColumn,
    endLineNumber: range.endLineNumber,
    endColumn: range.endColumn,
  }
}

function rangeText(ctx: DocumentEditorContext, content: string, range: EditorRange): string | null {
  const start = ctx.editor.getOffsetFromPosition({
    lineNumber: range.startLineNumber,
    column: range.startColumn,
  })
  const end = ctx.editor.getOffsetFromPosition({
    lineNumber: range.endLineNumber,
    column: range.endColumn,
  })
  if (typeof start !== 'number' || typeof end !== 'number' || end < start) return null
  return content.slice(start, end)
}

function findBestTextMatch(
  content: string,
  needle: string,
  around: number,
  prefix?: string,
  suffix?: string,
): number {
  let best = -1
  let bestScore = Number.NEGATIVE_INFINITY
  let index = content.indexOf(needle)
  while (index >= 0) {
    const distance = Math.abs(index - around)
    const before = content.slice(Math.max(0, index - 80), index)
    const after = content.slice(index + needle.length, index + needle.length + 80)
    const score =
      commonSuffixLength(before, prefix || '') +
      commonPrefixLength(after, suffix || '') -
      distance / 1000
    if (score > bestScore) {
      best = index
      bestScore = score
    }
    index = content.indexOf(needle, index + Math.max(1, needle.length))
  }
  return best
}

function commonPrefixLength(a: string, b: string): number {
  const max = Math.min(a.length, b.length)
  let count = 0
  while (count < max && a.charCodeAt(count) === b.charCodeAt(count)) count += 1
  return count
}

function commonSuffixLength(a: string, b: string): number {
  const max = Math.min(a.length, b.length)
  let count = 0
  while (
    count < max &&
    a.charCodeAt(a.length - 1 - count) === b.charCodeAt(b.length - 1 - count)
  ) {
    count += 1
  }
  return count
}
