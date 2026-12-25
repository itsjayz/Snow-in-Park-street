#!/usr/bin/env bash
# Puts the version that is on GitHub's main branch online: bash publish.sh
# It builds from a fresh copy of main, so files git ignores can never go public.
set -euo pipefail
repo=$(git remote get-url origin)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
git clone -q --depth 1 -b main "$repo" "$work/game"
(cd "$work/game" && npm ci --silent && npm run build)
cd "$work/game/dist"
touch .nojekyll
git init -q -b gh-pages .
git config user.name "$(git -C "$work/game" log -1 --format=%an)"
git config user.email "$(git -C "$work/game" log -1 --format=%ae)"
git add -A
git commit -q -m "Publish the game"
git push -f "$repo" gh-pages
