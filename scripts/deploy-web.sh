#!/usr/bin/env bash
# Build the web app and publish it to https://fivestarcapital.vercel.app
# Only the built site is uploaded (never the source). The Vercel token is injected by the
# cloud environment's network proxy; locally, set VERCEL_TOKEN instead.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT=$(mktemp -d)
(cd "$ROOT/app" && EXPO_OFFLINE=1 CI=1 npx expo export --platform web --output-dir "$OUT/site" >/dev/null)
mkdir -p "$OUT/site/.vercel"
cp "$ROOT/deploy/vercel.json" "$OUT/site/vercel.json"
cp "$ROOT/deploy/vercel-project.json" "$OUT/site/.vercel/project.json"
(cd "$OUT/site" && npx --yes vercel@latest deploy --prod --yes --token "${VERCEL_TOKEN:-proxyinjectedplaceholder}" | tail -1)
rm -rf "$OUT"
