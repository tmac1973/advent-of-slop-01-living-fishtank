#!/usr/bin/env bash
# Builds every day_NN folder into _site/day_NN/ and writes _site/index.html, the list of days. Run from the root of
# the repository, with SITE_URL set to the address of the published site.
#
# How a day is built, the first rule that applies:
#   1. day_NN/build.sh exists: `bash build.sh` in the folder, which must leave day_NN/dist/.
#   2. day_NN/package.json exists: `pnpm install` and `pnpm build`, which must leave day_NN/dist/.
#   3. Otherwise the folder is published as it is.
# The result must have an index.html. VITE_SITE_URL is set to the day's own address, for its og: tags.
#
# Days that have not changed are not built again. Every day's result is kept in .days-cache/day_NN/, next to
# .days-cache/day_NN.source, the key it was built from: the git tree hash of the folder, and of .github/ (this script
# and the workflow), the Node and pnpm versions and the site address. If the key is the same, the result is reused.
set -euo pipefail

site="${SITE_URL:?SITE_URL must be the address of the published site}"
site="${site%/}"
cache=.days-cache
next=.days-next
out=_site

shopt -s nullglob

fail() {
  echo "::error::$1"
  exit 1
}

rm -rf "$next" "$out"
mkdir -p "$cache" "$next" "$out"
[ -n "$(ls -A "$cache")" ] || echo "Cache empty: building every day."

shared="$(git rev-parse HEAD:.github) node $(node --version) pnpm $(pnpm --version) site $site"

# The days are the day_* folders committed at HEAD: what the cache key is made from.
for day in $(git ls-tree -d --name-only HEAD | grep '^day_'); do
  [[ "$day" =~ ^day_(0[1-9]|1[0-9]|2[0-4])$ ]] || fail "$day: day folders are day_01 to day_24"
  tree="$(git rev-parse "HEAD:$day")"
  key="$tree $shared"
  if [ -f "$cache/$day.source" ] && [ "$(cat "$cache/$day.source")" = "$key" ]; then
    cp -R "$cache/$day" "$next/$day"
    cp "$cache/$day.source" "$next/$day.source"
    echo "$day unchanged (tree ${tree:0:7}), reused"
    continue
  fi

  start=$SECONDS
  if [ -f "$day/build.sh" ]; then
    how=build.sh
    (cd "$day" && VITE_SITE_URL="$site/$day" bash build.sh) || fail "$day: build.sh failed"
    result="$day/dist"
  elif [ -f "$day/package.json" ]; then
    how='pnpm build'
    (cd "$day" && pnpm install --frozen-lockfile && VITE_SITE_URL="$site/$day" pnpm build) ||
      fail "$day: pnpm install or pnpm build failed"
    result="$day/dist"
  else
    how='as is'
    result="$day"
  fi
  [ -f "$result/index.html" ] || fail "$day: no index.html in $result/ (built: $how)"
  mkdir "$next/$day"
  cp -R "$result/." "$next/$day/"
  printf '%s' "$key" > "$next/$day.source"
  echo "$day built ($how) in $((SECONDS - start))s"
done

# The cache now holds exactly the days that exist; a deleted folder leaves nothing behind.
rm -rf "$cache"
mv "$next" "$cache"
for result in "$cache"/day_*/; do
  cp -R "${result%/}" "$out/"
done
node .github/publish/index.mjs "$site" "$out"
