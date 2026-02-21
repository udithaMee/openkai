#!/bin/bash
# Kai Memory System V3 - Start Script
# Starts all required services

set -e

echo "Starting Kai Memory System V3..."

# Check if Docker containers are running
if ! docker ps | grep -q kai-postgres; then
    echo "Starting Docker containers..."
    cd docker
    docker-compose up -d
    cd ..

    echo "Waiting for services to be ready..."
    sleep 5
else
    echo "Docker containers already running"
fi

# Verify health
echo "Checking system health..."
npm run health

echo "Starting MCP server..."
npm start
