#!/bin/sh
# Builds the app and publishes dist/ to the gh-pages branch (GitHub Pages).
set -e
cd "$(dirname "$0")/.."
REMOTE=$(git remote get-url origin)
NAME=$(git config user.name)
EMAIL=$(git config user.email)
node scripts/build.js
cd dist
rm -rf .git
git init -q -b gh-pages
git add -A
git -c user.name="$NAME" -c user.email="$EMAIL" commit -q -m "Deploy $(date -u +%Y-%m-%dT%H:%MZ)"
git -c http.postBuffer=157286400 push -q -f "$REMOTE" gh-pages  # large buffer: the pose model and wasm are ~25 MB
rm -rf .git
echo "Deployed to gh-pages."
