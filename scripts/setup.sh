#!/bin/bash
# Kai Memory System V3 - Setup Script
# This script sets up the complete environment for first-time use

set -e

echo "=================================================="
echo "Kai Memory System V3 - Initial Setup"
echo "=================================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if .env exists
if [ ! -f .env ]; then
    echo -e "${YELLOW}Creating .env file from template...${NC}"
    cp .env.example .env
    echo -e "${GREEN}✓ .env file created${NC}"
    echo -e "${YELLOW}⚠ IMPORTANT: Edit .env and set POSTGRES_PASSWORD before continuing!${NC}"
    echo ""
    read -p "Press Enter after you've set the password in .env..."
else
    echo -e "${GREEN}✓ .env file already exists${NC}"
fi

# Check if Docker is installed
if ! command -v docker &> /dev/null; then
    echo -e "${RED}✗ Docker is not installed${NC}"
    echo "Please install Docker Desktop from https://www.docker.com/products/docker-desktop"
    exit 1
fi
echo -e "${GREEN}✓ Docker is installed${NC}"

# Check if Docker Compose is installed
if ! command -v docker-compose &> /dev/null; then
    echo -e "${RED}✗ Docker Compose is not installed${NC}"
    echo "Please install Docker Compose"
    exit 1
fi
echo -e "${GREEN}✓ Docker Compose is installed${NC}"

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo -e "${RED}✗ Node.js is not installed${NC}"
    echo "Please install Node.js 18+ from https://nodejs.org"
    exit 1
fi
NODE_VERSION=$(node -v)
echo -e "${GREEN}✓ Node.js ${NODE_VERSION} is installed${NC}"

# Install npm dependencies
echo ""
echo "Installing npm dependencies..."
npm install
echo -e "${GREEN}✓ Dependencies installed${NC}"

# Create backups directory
mkdir -p backups
echo -e "${GREEN}✓ Backups directory created${NC}"

# Start Docker containers
echo ""
echo "Starting Docker containers (PostgreSQL + Redis)..."
cd docker
docker-compose up -d
cd ..

# Wait for PostgreSQL to be ready
echo "Waiting for PostgreSQL to be ready..."
sleep 10

# Check PostgreSQL health
MAX_RETRIES=30
RETRY_COUNT=0
while [ $RETRY_COUNT -lt $MAX_RETRIES ]; do
    if docker exec kai-postgres pg_isready -U postgres > /dev/null 2>&1; then
        echo -e "${GREEN}✓ PostgreSQL is ready${NC}"
        break
    fi
    RETRY_COUNT=$((RETRY_COUNT+1))
    echo "Waiting for PostgreSQL... (${RETRY_COUNT}/${MAX_RETRIES})"
    sleep 2
done

if [ $RETRY_COUNT -eq $MAX_RETRIES ]; then
    echo -e "${RED}✗ PostgreSQL failed to start${NC}"
    exit 1
fi

# Check Redis health
if docker exec kai-redis redis-cli ping > /dev/null 2>&1; then
    echo -e "${GREEN}✓ Redis is ready${NC}"
else
    echo -e "${YELLOW}⚠ Redis is not responding (will run in degraded mode)${NC}"
fi

# Run migrations
echo ""
echo "Running database migrations..."
npm run migrate
echo -e "${GREEN}✓ Database initialized${NC}"

# Run health check
echo ""
echo "Running system health check..."
npm run health

echo ""
echo "=================================================="
echo -e "${GREEN}✓ Setup complete!${NC}"
echo "=================================================="
echo ""
echo "Next steps:"
echo "  1. Start the MCP server: npm start"
echo "  2. Configure Claude Desktop to use this server"
echo "  3. Check docs/QUICKSTART.md for usage examples"
echo ""
echo "Useful commands:"
echo "  npm start          - Start the MCP server"
echo "  npm run health     - Check system health"
echo "  npm run backup     - Backup database"
echo "  npm run docker:logs - View Docker logs"
echo "  npm test           - Run tests"
echo ""
