#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
node_modules/.bin/esbuild apps/desktop/src/z/main.tsx --bundle --target=safari16 --minify --define:process.env.NODE_ENV='"production"' --outfile=z-mac/web/app.js
