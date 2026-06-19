import type {
  DocumentEditorActivationContext,
  DocumentEditorRange,
  DocumentEditorSelection,
} from '@refmdio/plugin-sdk'

export type EditorRange = DocumentEditorRange

export type EditorSelection = DocumentEditorSelection

// Extend the editor API to include onGlyphClick
export type ExtendedEditorApi = {
  onGlyphClick(callback: (lineNumber: number, className: string) => void): () => void
}

export type CommentItem = {
  cid: string
  body: string
  tags: string[]
  authorId?: string
  authorName?: string
  createdAt: string
  updatedAt?: string
}

export type ProposedChange = {
  kind: 'replace' | 'delete' | 'insert' | 'highlight'
  range?: EditorRange
  text?: string
}

export type CommentThreadData = {
  tid: string
  anchorText?: string
  anchorPrefix?: string
  anchorSuffix?: string
  anchorRange?: EditorRange
  anchorOffset?: number
  anchored: boolean
  resolved: boolean
  tags: string[]
  comments: CommentItem[]
  proposedChange?: ProposedChange
  createdAt: string
  updatedAt: string
  resolvedAt?: string | null
  resolvedBy?: string | null
}

export type CommentThreadRecord = {
  id: string
  kind: string
  data: CommentThreadData
  createdAt?: string
  updatedAt?: string
}

export type ResolvedAnchor = {
  anchorRange: EditorRange | null
  hiddenRange: EditorRange | null
  targetRange: EditorRange | null
  anchored: boolean
  order: number
}

export type DocumentEditorContext = DocumentEditorActivationContext & {
  editor: DocumentEditorActivationContext['editor'] & ExtendedEditorApi
}
