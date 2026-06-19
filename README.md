# Comments Plugin

Comments adds editor-attached discussion threads to RefMD Markdown documents. It lets you anchor comments to the current cursor or selection without changing the document source.

## Added Features (by @zeigerpuppy)

> Note that the implementation of these changes involves a few hacks and may even break some other plugin features.
> The aim currently was to get overall commenting features working
> The main difficulties encountered were in working with the preview pane (and expecially the "Preview Only" mode) - as the comment plugin pane is not loaded in this view.  This means we're actually using two methods. Would be good to allow a single method.

### Commenting Plugin

- added feature to allow selecting of comment thread from editor markers
- using direct method to populate comments modal in Preview Only mode - `listPluginRecords` - see changes below
- debounced updates on editing so that markers in preview don't flicker during editing
- debounced search inputs
- enabled auto-opening of the comment pane when a marker is pressed

### Refmd App changes made to support plugin features

- added a comment preview modal in "Preview Only" mode
   - this lists comments
- added comment markers in Preview Only mode
   - there were some timing issues, requiring a reload to add the elements to the DOM after the page loads
   - markers are clickable to show comments on that line.
   - required some duplication of CSS styles from plugin
- added clickable markers for comments in the editor and preview panes
   - these markers are clickable and will cycle through comments if there is more than one comment per line
- adjusted glyphMargin width (too wide with comment markers)
   - see https://github.com/suren-atoyan/monaco-react/discussions/303


## ToDo

- [ ] enable some method for editing comments from the "Preview Only" mode.  It would be sufficient to allow the opening of the Comments plugin sidebar when in this mode, but plugins can't be loaded from this mode at the moment.
- [x] fixed - if RefMD is loaded in "Preview Only" mode, then the comments markers are not shown.  It does show comments if the split view is loaded first
- [ ] allow sharing of comments for non-logged in users (not working for single document share)
- [ ] clean up debugging output (lots of it added for comment and marker selection)
- [ ] check if multi-user comments trigger updates in comment markers - particularly in preview views (we have added a listener for `comments:updated`)

## Features

- Create comment threads from the current cursor or selection
- Store threads, replies, tags, and resolved state in plugin records
- Show threads in the editor right pane
- Highlight anchors and selected ranges through the host editor API
- Search, filter by tag, and show or hide resolved threads

## Install in RefMD

1. Download the release archive from:
   `https://github.com/refmdio/comments-plugin/releases/download/<tag>/comments-plugin.zip`
2. Inside RefMD, open **Plugins** -> **Install from URL** and paste the link.
3. Open a Markdown document. The editor pane shows **Comments** for document discussion.

## Build from Source

### Prerequisites

- Rust toolchain with `wasm32-wasip1` target
- Node.js 20+

```bash
# Set up Rust toolchain
rustup default stable
rustup target add wasm32-wasip1

# Install frontend dependencies
cd frontend
npm install

# Build backend WASM
cd ../backend
cargo build --release --target wasm32-wasip1

# Build frontend bundle
cd ../frontend
npm run build

# Package into zip
cd ..
rm -rf dist && mkdir -p dist/backend
cp backend/target/wasm32-wasip1/release/comments_plugin_backend.wasm dist/backend/plugin.wasm
cp frontend/dist/index.mjs dist/index.mjs
cp plugin.json dist/plugin.json
(cd dist && zip -r ../comments-plugin.zip .)
```

The resulting `comments-plugin.zip` can be installed via **Plugins** -> **Install from URL**.
