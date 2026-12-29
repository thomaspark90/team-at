#!/bin/bash
# 맥미니에 한 번 설치: 매일 06:00 에 run.sh 를 돌리는 launchd 등록.
#   1) ~/.config/team-at/schedule-sheet-sync.env 에  SCHEDULE_SYNC_TOKEN=...  한 줄(없으면 이 스크립트가 물어본다)
#   2) ./install.sh
# 로그: ~/Library/Logs/team-at-schedule-sheet-sync.log · 해제: launchctl bootout gui/$(id -u)/space.team-at.schedule-sheet-sync
set -euo pipefail
LABEL="space.team-at.schedule-sheet-sync"
DIR="$(cd "$(dirname "$0")" && pwd)"
DEST="$HOME/.config/team-at"
ENV_FILE="$DEST/schedule-sheet-sync.env"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/team-at-schedule-sheet-sync.log"

mkdir -p "$DEST" "$HOME/Library/LaunchAgents"
if [ ! -f "$ENV_FILE" ]; then
  read -r -s -p "SCHEDULE_SYNC_TOKEN: " TOKEN; echo
  printf 'SCHEDULE_SYNC_TOKEN=%s\n' "$TOKEN" > "$ENV_FILE"
fi
chmod 600 "$ENV_FILE"
# 저장소 위치가 바뀌어도 돌도록 스크립트를 복사해 둔다
install -m 755 "$DIR/run.sh" "$DEST/schedule-sheet-sync.sh"

cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$DEST/schedule-sheet-sync.sh</string></array>
  <key>StartCalendarInterval</key><dict><key>Hour</key><integer>6</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict></plist>
PL
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "등록 완료 — 매일 06:00. 지금 미리보기: $DEST/schedule-sheet-sync.sh dry"
