#!/bin/bash
# Kai Memory System V3 - Restore Script
# Restores the PostgreSQL database from a backup file

set -e

# Check if backup file is provided
if [ -z "$1" ]; then
    echo "Usage: ./restore.sh <backup_file>"
    echo ""
    echo "Available backups:"
    ls -lh ./backups/*.sql.gz 2>/dev/null || echo "No backups found"
    exit 1
fi

BACKUP_FILE="$1"

# Check if backup file exists
if [ ! -f "$BACKUP_FILE" ]; then
    echo "✗ Backup file not found: $BACKUP_FILE"
    exit 1
fi

echo "=================================================="
echo "WARNING: This will OVERWRITE the current database!"
echo "Backup file: $BACKUP_FILE"
echo "=================================================="
echo ""
read -p "Are you sure you want to continue? (yes/no): " CONFIRM

if [ "$CONFIRM" != "yes" ]; then
    echo "Restore cancelled"
    exit 0
fi

echo "Restoring database from backup..."

# Drop existing database and recreate
docker exec kai-postgres psql -U postgres -c "DROP DATABASE IF EXISTS kai;"
docker exec kai-postgres psql -U postgres -c "CREATE DATABASE kai;"

# Restore from backup
gunzip < "$BACKUP_FILE" | docker exec -i kai-postgres psql -U postgres -d kai

echo "✓ Database restored successfully"
echo ""
echo "You may need to restart the MCP server for changes to take effect"
