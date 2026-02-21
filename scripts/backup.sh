#!/bin/bash
# Kai Memory System V3 - Backup Script
# Creates a timestamped backup of the PostgreSQL database

set -e

# Load environment variables
if [ -f .env ]; then
    export $(cat .env | grep -v '^#' | xargs)
fi

# Configuration
BACKUP_DIR="${BACKUP_DIR:-./backups}"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="${BACKUP_DIR}/kai_backup_${TIMESTAMP}.sql.gz"

# Create backup directory if it doesn't exist
mkdir -p "$BACKUP_DIR"

echo "Creating backup of Kai database..."
echo "Backup file: $BACKUP_FILE"

# Create backup using docker exec
docker exec kai-postgres pg_dump -U postgres -d kai | gzip > "$BACKUP_FILE"

# Check if backup was successful
if [ -f "$BACKUP_FILE" ]; then
    FILE_SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
    echo "✓ Backup created successfully: $BACKUP_FILE (${FILE_SIZE})"

    # Cleanup old backups if retention is set
    if [ ! -z "$BACKUP_RETENTION_DAYS" ]; then
        echo "Cleaning up backups older than ${BACKUP_RETENTION_DAYS} days..."
        find "$BACKUP_DIR" -name "kai_backup_*.sql.gz" -mtime +${BACKUP_RETENTION_DAYS} -delete
        echo "✓ Old backups cleaned up"
    fi
else
    echo "✗ Backup failed"
    exit 1
fi

# List recent backups
echo ""
echo "Recent backups:"
ls -lh "$BACKUP_DIR" | tail -n 5
