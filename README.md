# Comments Plugin

Comments adds editor-attached discussion threads to RefMD Markdown documents. It lets you anchor comments to the current cursor or selection without changing the document source.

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
