export const STYLE = `
.comments-panel {
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.comments-root {
  box-sizing: border-box;
  height: 100%;
  min-height: 0;
  overflow: auto;
  padding: 9px 10px 12px;
  color: var(--foreground, #111827);
  background: transparent;
  font: 12px/1.45 ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
}

.comments-section {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 9px;
  margin-bottom: 10px;
  border-bottom: 1px solid var(--border, rgba(120, 120, 120, .22));
  border-radius: 7px;
  background: color-mix(in srgb, var(--muted, #f3f4f6) 16%, transparent);
}

.comments-section-title {
  font-weight: 650;
  font-size: 12.5px;
  letter-spacing: 0;
}

.comments-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 1px 0 8px;
  margin-bottom: 6px;
  border-bottom: 1px solid var(--border, rgba(120, 120, 120, .2));
}

.comments-summary {
  min-width: 0;
  color: var(--muted-foreground, #6b7280);
  font-size: 12px;
  font-weight: 500;
}

.comments-toolbar-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.comments-selection,
.comments-muted,
.comments-empty,
.comments-thread-meta,
.comments-comment-meta,
.comments-preview-meta {
  color: var(--muted-foreground, #6b7280);
  font-size: 11.5px;
}

.comments-input,
.comments-textarea {
  box-sizing: border-box;
  width: 100%;
  border: 1px solid var(--border, rgba(120, 120, 120, .28));
  border-radius: 6px;
  background: color-mix(in srgb, var(--background, #fff) 72%, transparent);
  color: var(--foreground, #111827);
  font: inherit;
  transition: border-color .12s ease, background-color .12s ease;
}

.comments-input:focus,
.comments-textarea:focus {
  outline: none;
  border-color: color-mix(in srgb, var(--primary, #2563eb) 55%, var(--border, rgba(120, 120, 120, .28)));
  background: var(--background, #fff);
}

.comments-input {
  height: 28px;
  padding: 0 8px;
}

.comments-textarea {
  min-height: 68px;
  resize: vertical;
  padding: 7px 8px;
}

.comments-button {
  height: 27px;
  border: 1px solid var(--border, rgba(120, 120, 120, .28));
  border-radius: 6px;
  padding: 0 10px;
  background: transparent;
  color: var(--foreground, #111827);
  font: inherit;
  cursor: pointer;
  transition: border-color .12s ease, background-color .12s ease, color .12s ease;
}

.comments-icon-button {
  position: relative;
  width: 28px;
  height: 28px;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--muted-foreground, #6b7280);
  cursor: pointer;
}

.comments-icon-button::before {
  content: "";
  position: absolute;
  left: 8px;
  top: 7px;
  width: 9px;
  height: 9px;
  border: 1.5px solid currentColor;
  border-radius: 999px;
}

.comments-icon-button::after {
  content: "";
  position: absolute;
  left: 18px;
  top: 17px;
  width: 6px;
  height: 1.5px;
  border-radius: 999px;
  background: currentColor;
  transform: rotate(45deg);
  transform-origin: left center;
}

.comments-icon-button:hover,
.comments-icon-button.is-active {
  border-color: var(--border, rgba(120, 120, 120, .24));
  background: color-mix(in srgb, var(--muted, #f3f4f6) 44%, transparent);
  color: var(--foreground, #111827);
}

.comments-button:hover:not(:disabled) {
  background: color-mix(in srgb, var(--muted, #f3f4f6) 56%, transparent);
}

.comments-button:disabled {
  cursor: not-allowed;
  opacity: .55;
}

.comments-primary {
  align-self: flex-end;
  min-width: 48px;
  border-color: color-mix(in srgb, var(--primary, #2563eb) 38%, var(--border, rgba(120, 120, 120, .28)));
  background: transparent;
  color: var(--primary, #2563eb);
}

.comments-toolbar .comments-primary {
  align-self: auto;
  min-width: 52px;
}

.comments-filters {
  display: grid;
  gap: 7px;
  padding-bottom: 10px;
  margin-bottom: 6px;
  border-bottom: 1px solid var(--border, rgba(120, 120, 120, .16));
}

.comments-filter-fields {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(96px, .4fr);
  gap: 7px;
}

.comments-composer-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  justify-content: flex-end;
}

.comments-check {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--muted-foreground, #6b7280);
  font-size: 11.5px;
}

.comments-resolved-toggle {
  justify-self: start;
}

.comments-thread-list {
  display: flex;
  flex-direction: column;
  gap: 0;
}

.comments-thread {
  border: 0;
  border-bottom: 1px solid var(--border, rgba(120, 120, 120, .16));
  border-radius: 0;
  overflow: hidden;
  background: transparent;
}

.comments-thread.is-active {
  border-radius: 7px;
  border-bottom-color: transparent;
  background: color-mix(in srgb, var(--primary, #2563eb) 7%, transparent);
  box-shadow: inset 2px 0 0 color-mix(in srgb, var(--primary, #2563eb) 70%, transparent);
}

.comments-thread.is-resolved {
  opacity: .78;
}

.comments-thread-head {
  display: flex;
  width: 100%;
  flex-direction: column;
  gap: 4px;
  border: 0;
  padding: 8px 7px 9px 9px;
  text-align: left;
  background: transparent;
  color: inherit;
  cursor: pointer;
  border-radius: 7px;
}

.comments-thread-head:hover {
  background: color-mix(in srgb, var(--accent, #e5e7eb) 20%, transparent);
}

.comments-thread-meta,
.comments-actions,
.comments-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 7px;
}

.comments-thread-meta:empty,
.comments-tags:empty {
  display: none;
}

.comments-preview {
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--foreground, #111827);
  font-size: 12px;
  line-height: 1.45;
}

.comments-preview-meta {
  margin-top: 1px;
}

.comments-anchor-preview {
  border-left: 2px solid color-mix(in srgb, var(--primary, #2563eb) 62%, transparent);
  padding-left: 7px;
  color: var(--muted-foreground, #6b7280);
  font-size: 12px;
  line-height: 1.45;
  white-space: pre-wrap;
  word-break: break-word;
}

.comments-status,
.comments-anchor-missing,
.comments-tag {
  display: inline-flex;
  align-items: center;
  min-height: 17px;
  border-radius: 999px;
  padding: 0;
  background: transparent;
  color: var(--muted-foreground, #6b7280);
}

.comments-anchor-missing {
  color: #d97706;
}

.comments-tag {
  padding: 0 6px;
  background: color-mix(in srgb, var(--muted, #f3f4f6) 42%, transparent);
  color: var(--muted-foreground, #6b7280);
}

.comments-thread-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 2px 9px 10px 10px;
  border-top: 1px solid var(--border, rgba(120, 120, 120, .18));
}

.comments-comments {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 2px 0 2px 2px;
  padding-left: 10px;
  border-left: 3px solid var(--border, rgba(120, 120, 120, .22));
}

.comments-comment {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 2px 0 8px;
  border-bottom: 1px solid var(--border, rgba(120, 120, 120, .12));
  background: transparent;
}

.comments-comment:last-child {
  border-bottom: 0;
  padding-bottom: 2px;
}

.comments-comment-body {
  white-space: pre-wrap;
  word-break: break-word;
}

.comments-thread-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.comments-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 0;
  height: 24px;
  border: 1px solid var(--border, rgba(120, 120, 120, .26));
  border-radius: 5px;
  padding: 0 8px;
  background: color-mix(in srgb, var(--background, #fff) 54%, transparent);
  color: var(--foreground, #111827);
  font: inherit;
  font-size: 11.5px;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: border-color .12s ease, background-color .12s ease, color .12s ease;
}

.comments-action:hover:not(:disabled) {
  border-color: color-mix(in srgb, var(--primary, #2563eb) 36%, var(--border, rgba(120, 120, 120, .26)));
  background: color-mix(in srgb, var(--muted, #f3f4f6) 48%, transparent);
}

.comments-action:disabled {
  cursor: not-allowed;
  opacity: .55;
}

.comments-reply {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 2px;
}

.comments-reply-title {
  color: var(--muted-foreground, #6b7280);
  font-size: 11.5px;
  font-weight: 650;
}

.comments-reply .comments-textarea {
  min-height: 54px;
}

.comments-reply .comments-composer-actions {
  justify-content: space-between;
}


.comments-decoration {
  background: color-mix(in srgb, #facc15 28%, transparent);
  border-bottom: 2px solid color-mix(in srgb, #eab308 85%, transparent);
}

.comments-decoration-active {
  background: color-mix(in srgb, #38bdf8 42%, transparent);
  border-bottom-color: #0284c7;
  border-bottom-width: 3px;
}

.comments-decoration-resolved {
  background: color-mix(in srgb, #94a3b8 18%, transparent);
  border-bottom: 1px dashed color-mix(in srgb, #64748b 75%, transparent);
}

.comments-decoration-missing {
  background: color-mix(in srgb, #f97316 28%, transparent);
  border-bottom: 2px dotted color-mix(in srgb, #ea580c 80%, transparent);
}

.comments-glyph,
.comments-glyph-resolved {
  position: relative;
  width: 12px;
  height: 22px;
  cursor: pointer;
}

.comments-glyph::before,
.comments-glyph-resolved::before {
  content: "";
  display: block;
  width: 8px;
  height: 8px;
  margin-left: 2px;
  margin-top: 4px;
  border-radius: 999px;
  background: #eab308;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.6);
}

.comments-glyph-resolved::before {
  background: #94a3b8;
}

/* Multiple comment dots on the same line */
.comments-glyph-multi-dot::before {
  background: #f59e0b; /* Slightly darker amber for secondary dots */
}

.comments-glyph-multi-dot.comments-glyph-resolved::before {
  background: #64748b; /* Darker gray for resolved secondary dots */
}

/* First dot on multi-comment lines keeps the original color */
.comments-glyph-multi-dot:first-of-type::before,
.comments-glyph:not(.comments-glyph-multi-dot)::before {
  background: #eab308;
}

/* Count badge for multiple comments on the same line (optional, can be used on first glyph) */
.comments-glyph-count {
  position: absolute;
  right: -6px;
  top: -4px;
  min-width: 12px;
  height: 12px;
  padding: 0 2px;
  border-radius: 999px;
  background: #2563eb;
  color: #fff;
  font-size: 9px;
  font-weight: 600;
  line-height: 12px;
  text-align: center;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.8);
  z-index: 10;
}

/* Preview pane markers - using data attributes and pseudo-elements */
.markdown-preview[data-has-comment-markers] [data-comment-line] {
  position: relative;
  cursor: pointer;
}

.markdown-preview[data-has-comment-markers] [data-comment-line][data-comment-type="active"]::before {
  content: "";
  position: absolute;
  left: -16px;
  top: 0;
  width: 8px;
  height: 8px;
  margin-top: 6px;
  border-radius: 999px;
  background: #eab308;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.6);
  pointer-events: auto;
  z-index: 10;
}

.markdown-preview[data-has-comment-markers] [data-comment-line][data-comment-type="active"]:hover::before {
  opacity: 0.8;
}

.markdown-preview[data-has-comment-markers] [data-comment-line][data-comment-type="resolved"]::before {
  background: #94a3b8;
}

.markdown-preview[data-has-comment-markers] [data-comment-line][data-comment-type="resolved"]:hover::before {
  opacity: 0.8;
}

.markdown-preview[data-has-comment-markers] [data-comment-line][data-comment-type="unlinked"]::before {
  background: #f97316;
}

.markdown-preview[data-has-comment-markers] [data-comment-line][data-comment-type="unlinked"]:hover::before {
  opacity: 0.8;
}

/* Add left padding to accommodate markers */
.markdown-preview[data-has-comment-markers] {
  padding-left: 20px;
}

/* Decoration link styles */
.comments-decoration-link {
  color: #2563eb;
  text-decoration: underline;
  cursor: pointer;
  font-weight: 500;
}

.comments-decoration-link:hover {
  color: #1d4ed8;
  text-decoration: none;
}

.comments-decoration-link:active {
  color: #1e40af;
}
`
