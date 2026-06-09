import { CommentsController } from './comments/controller'
import { STYLE } from './comments/styles'
import type { DocumentEditorContext } from './comments/types'

const STYLE_ID = 'comments-plugin-style'

export async function canActivateDocumentEditor(ctx: { document?: { type?: string | null } }) {
  const type = String(ctx.document?.type || '').toLowerCase()
  return !type || type === 'markdown' || type === 'document'
}

export async function activateDocumentEditor(ctx: DocumentEditorContext) {
  injectStyle()
  const controller = new CommentsController(ctx)
  controller.mountDocumentPane()
  await controller.load()
  return () => controller.dispose()
}

export async function canOpen() {
  return false
}

export async function getRoute() {
  return null
}

export async function exec(action: string) {
  if (action === 'comments.ping') return { ok: true }
  return { ok: false, error: { code: 'UNKNOWN_ACTION' } }
}

export default function mount(container: HTMLElement) {
  container.replaceChildren()
}

function injectStyle() {
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = STYLE
  document.head.append(style)
}
