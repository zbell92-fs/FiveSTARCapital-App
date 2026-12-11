#!/usr/bin/env bash
# Deploy a Supabase Edge Function from supabase/functions/<name>/index.ts through the Management API.
# Usage: scripts/deploy-function.sh <name> [verify_jwt=false]
# The access token is added by the cloud session's network proxy (or set SUPABASE_ACCESS_TOKEN locally).
set -euo pipefail
NAME=$1; VERIFY=${2:-false}; REF=vthbsuwaeapizefqipjp
ROOT=$(cd "$(dirname "$0")/.." && pwd)
cd "$ROOT/supabase/functions/$NAME"
curl -sS -X POST "https://api.supabase.com/v1/projects/$REF/functions/deploy?slug=$NAME" \
  -H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN:-proxy-injected}" \
  -F "metadata={\"entrypoint_path\":\"index.ts\",\"name\":\"$NAME\",\"verify_jwt\":$VERIFY};type=application/json" \
  -F "file=@index.ts;type=application/typescript"
echo
