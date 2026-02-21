#!/bin/bash
# Kai Memory System V3 - Stop Script
# Gracefully stops all services

set -e

echo "Stopping Kai Memory System V3..."

# Stop Docker containers
echo "Stopping Docker containers..."
cd docker
docker-compose down
cd ..

echo "✓ All services stopped"
