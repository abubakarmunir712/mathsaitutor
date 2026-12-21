#!/usr/bin/env bash
# Daily Postgres backup (compressed, verified). Keeps 14 days by default.
# Cron (as the user that runs docker):
#   15 2 * * * /opt/app/deploy/backup.sh >> /var/log/mab-backup.log 2>&1
# Copy /var/backups/maths-ai-bridge off the server as well (rclone, rsync or your host's snapshots).
# Restore: see README, "Backups".
set -euo pipefail
cd "$(dirname "$0")/.."
BACKUP_DIR="${BACKUP_DIR:-/var/backups/maths-ai-bridge}"
KEEP_DAYS="${KEEP_DAYS:-14}"
mkdir -p "$BACKUP_DIR"
FILE="$BACKUP_DIR/mathsaibridge-$(date +%Y%m%d-%H%M%S).sql.gz"

# Never leave a half-written or empty backup behind: write to a temp name, check it, then rename.
if ! docker compose exec -T postgres pg_dump -U mab -d mathsaibridge --no-owner | gzip > "$FILE.partial"; then
  rm -f "$FILE.partial"
  echo "$(date -Is) BACKUP FAILED" >&2
  exit 1
fi
gzip -t "$FILE.partial"
mv "$FILE.partial" "$FILE"
find "$BACKUP_DIR" -name 'mathsaibridge-*.sql.gz' -mtime +"$KEEP_DAYS" -delete
echo "$(date -Is) backup written: $FILE ($(du -h "$FILE" | cut -f1))"
