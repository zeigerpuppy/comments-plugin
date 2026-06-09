import type { CommentItem, CommentThreadData, CommentThreadRecord, DocumentEditorContext } from './types'

export const THREAD_KIND = 'comment-thread'

export async function listThreads(ctx: DocumentEditorContext): Promise<CommentThreadRecord[]> {
  const out: CommentThreadRecord[] = []
  let offset = 0
  const limit = 200

  for (;;) {
    const response = await ctx.records.list(THREAD_KIND, { limit, offset })
    const items = normalizeRecordItems(response)
    out.push(...items)
    if (items.length < limit) break
    offset += limit
  }

  return out.filter((item) => item.id && item.data?.tid)
}

export async function createThreadRecord(ctx: DocumentEditorContext, data: CommentThreadData): Promise<CommentThreadRecord> {
  await ctx.actions.exec('comments.create_thread', {
    kind: THREAD_KIND,
    data,
  })
  const threads = await listThreads(ctx)
  return threads.find((thread) => thread.data.tid === data.tid) ?? {
    id: data.tid,
    kind: THREAD_KIND,
    data,
  }
}

export async function patchThreadRecord(
  ctx: DocumentEditorContext,
  record: CommentThreadRecord,
  patch: Partial<CommentThreadData>,
): Promise<CommentThreadRecord> {
  const updatedAt = new Date().toISOString()
  const nextData = {
    ...record.data,
    ...patch,
    updatedAt,
  }
  await ctx.actions.exec('comments.update_thread', {
    id: record.id,
    patch: {
      ...patch,
      updatedAt,
    },
  })
  return {
    ...record,
    data: nextData,
    updatedAt,
  }
}

export async function appendThreadReplyRecord(
  ctx: DocumentEditorContext,
  record: CommentThreadRecord,
  comment: CommentItem,
): Promise<CommentThreadRecord> {
  const updatedAt = new Date().toISOString()
  await ctx.actions.exec('comments.add_reply', {
    id: record.id,
    comment,
    updatedAt,
  })
  const threads = await listThreads(ctx)
  return threads.find((thread) => thread.id === record.id || thread.data.tid === record.data.tid) ?? {
    ...record,
    data: {
      ...record.data,
      comments: [...record.data.comments, comment],
      updatedAt,
    },
    updatedAt,
  }
}

function normalizeRecordItems(response: unknown): CommentThreadRecord[] {
  const value = response as any
  const items = Array.isArray(value?.items)
    ? value.items
    : Array.isArray(value?.data?.items)
      ? value.data.items
      : Array.isArray(value)
        ? value
        : []
  return items.map(normalizeRecord).filter(Boolean)
}

function normalizeRecord(value: unknown): CommentThreadRecord {
  const item = value as any
  const data = item?.data && typeof item.data === 'object' ? item.data : item
  return {
    id: String(item?.id || data?.id || ''),
    kind: String(item?.kind || THREAD_KIND),
    data: normalizeThreadData(data),
    createdAt: item?.createdAt,
    updatedAt: item?.updatedAt,
  }
}

function normalizeThreadData(data: any): CommentThreadData {
  return {
    tid: String(data?.tid || ''),
    anchorText: typeof data?.anchorText === 'string' ? data.anchorText : undefined,
    anchorPrefix: typeof data?.anchorPrefix === 'string' ? data.anchorPrefix : undefined,
    anchorSuffix: typeof data?.anchorSuffix === 'string' ? data.anchorSuffix : undefined,
    anchorRange: data?.anchorRange,
    anchorOffset: typeof data?.anchorOffset === 'number' ? data.anchorOffset : undefined,
    anchored: data?.anchored !== false,
    resolved: Boolean(data?.resolved),
    tags: Array.isArray(data?.tags) ? data.tags.filter((tag: unknown) => typeof tag === 'string') : [],
    comments: Array.isArray(data?.comments)
      ? data.comments.map((comment: any) => ({
          cid: String(comment?.cid || ''),
          body: String(comment?.body || ''),
          tags: Array.isArray(comment?.tags) ? comment.tags.filter((tag: unknown) => typeof tag === 'string') : [],
          authorId: typeof comment?.authorId === 'string' ? comment.authorId : undefined,
          authorName: typeof comment?.authorName === 'string' ? comment.authorName : undefined,
          createdAt: String(comment?.createdAt || new Date().toISOString()),
          updatedAt: typeof comment?.updatedAt === 'string' ? comment.updatedAt : undefined,
        }))
      : [],
    proposedChange: data?.proposedChange,
    createdAt: String(data?.createdAt || new Date().toISOString()),
    updatedAt: String(data?.updatedAt || data?.createdAt || new Date().toISOString()),
    resolvedAt: typeof data?.resolvedAt === 'string' ? data.resolvedAt : null,
    resolvedBy: typeof data?.resolvedBy === 'string' ? data.resolvedBy : null,
  }
}
