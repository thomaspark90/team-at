#!/bin/bash
# 근무표 시트 → 앱 계획 동기화 호출(맥미니 launchd, 하루 한 번).
# 시트를 읽고 반영하는 일은 서버(/api/garden-schedule/sheet-sync)가 한다 — 이 스크립트는 시각에 맞춰 부르기만 한다.
#   ./run.sh        실제 반영
#   ./run.sh dry    바뀔 내용만 보기(쓰지 않음)
set -euo pipefail
ENV_FILE="$HOME/.config/team-at/schedule-sheet-sync.env"
# shellcheck disable=SC1090
source "$ENV_FILE"
: "${SCHEDULE_SYNC_TOKEN:?$ENV_FILE 에 SCHEDULE_SYNC_TOKEN 이 없습니다}"
BASE="${TEAM_AT_URL:-https://team-at-apps.vercel.app}"
QUERY=""
[ "${1:-}" = "dry" ] && QUERY="?dry=1"

echo "== $(date '+%Y-%m-%d %H:%M:%S') 시작${QUERY:+ (dry)}"
BODY="$(mktemp)"
trap 'rm -f "$BODY"' EXIT
CODE="$(curl -sS -o "$BODY" -w '%{http_code}' --max-time 90 --retry 2 --retry-delay 30 \
  -X POST -H "x-schedule-sync-token: $SCHEDULE_SYNC_TOKEN" "$BASE/api/garden-schedule/sheet-sync$QUERY" || echo 000)"
cat "$BODY"; echo
if [ "$CODE" != "200" ] || ! grep -q '"ok":true' "$BODY"; then
  echo "== 실패 (HTTP $CODE)"
  osascript -e 'display notification "근무표 시트 동기화 실패 — 로그를 확인하세요" with title "❌ team-at 스케줄" sound name "Glass"' || true
  exit 1
fi
echo "== 완료"
