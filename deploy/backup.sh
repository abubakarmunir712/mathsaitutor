#!/usr/bin/env sh
# Daily Postgres backup. Keeps the last 14 days.
# Cron (as the deploy user):  15 2 * * * /opt/maths-ai-bridge/deploy/backup.sh >> /var/log/mab-backup.log 2>&1
set -eu
cd "$(dirname "$0")/.."
BACKUP_DIR="${BACKUP_DIR:-/var/backups/maths-ai-bridge}"
mkdir -p "$BACKUP_DIR"
FILE="$BACKUP_DIR/mathsaibridge-$(date +%Y%m%d-%H%M%S).sql.gz"
docker compose exec -T postgres pg_dump -U mab -d mathsaibridge --no-owner | gzip > "$FILE"
find "$BACKUP_DIR" -name 'mathsaibridge-*.sql.gz' -mtime +14 -delete
echo "$(date -Is) backup written: $FILE ($(du -h "$FILE" | cut -f1))"
