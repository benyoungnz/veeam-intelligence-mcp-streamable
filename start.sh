#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${YELLOW}Veeam MCP Wrapper - Docker Start Script${NC}"
echo "============================================="

# Check if config.json exists
if [ ! -f "config.json" ]; then
    echo -e "${RED}Error: config.json not found!${NC}"
    echo "Please copy config.example.json to config.json and configure it:"
    echo "  cp config.example.json config.json"
    exit 1
fi

# Extract port from config.json (falls back to 3000)
PORT=$(python3 -c "import json; print(json.load(open('config.json'))['server'].get('port', 3000))" 2>/dev/null || echo "3000")
export PORT
echo "Using port: $PORT"

# Parse command line arguments
REBUILD=false
CLEAN=false
LOGS=false

while [[ $# -gt 0 ]]; do
    case $1 in
        --rebuild|-r)
            REBUILD=true
            shift
            ;;
        --clean|-c)
            CLEAN=true
            shift
            ;;
        --logs|-l)
            LOGS=true
            shift
            ;;
        --help|-h)
            echo "Usage: $0 [OPTIONS]"
            echo ""
            echo "Options:"
            echo "  -r, --rebuild    Force rebuild of the Docker image"
            echo "  -c, --clean      Remove existing container and image before rebuild"
            echo "  -l, --logs       Follow container logs after starting"
            echo "  -h, --help       Show this help message"
            exit 0
            ;;
        *)
            echo -e "${RED}Unknown option: $1${NC}"
            exit 1
            ;;
    esac
done

# Clean if requested
if [ "$CLEAN" = true ]; then
    echo -e "${YELLOW}Cleaning up existing container and image...${NC}"

    # Stop and remove container
    if docker ps -a --format '{{.Names}}' | grep -q '^veeam-mcp-wrapper$'; then
        echo "Stopping container..."
        docker stop veeam-mcp-wrapper 2>/dev/null || true
        echo "Removing container..."
        docker rm veeam-mcp-wrapper 2>/dev/null || true
    fi

    # Remove image
    if docker images --format '{{.Repository}}:{{.Tag}}' | grep -q '^veeam-mcp-wrapper:latest$'; then
        echo "Removing image..."
        docker rmi veeam-mcp-wrapper:latest 2>/dev/null || true
    fi

    # Clean up dangling images
    echo "Cleaning dangling images..."
    docker image prune -f 2>/dev/null || true

    echo -e "${GREEN}Cleanup complete${NC}"
fi

# Build/rebuild
if [ "$CLEAN" = true ] || [ "$REBUILD" = true ]; then
    echo -e "${YELLOW}Building Docker image...${NC}"
    docker compose build --no-cache
    echo -e "${GREEN}Build complete${NC}"
fi

# Remove stale container if it exists but isn't managed by this compose project
if docker ps -a --format '{{.Names}}' | grep -q '^veeam-mcp-wrapper$'; then
    echo -e "${YELLOW}Removing stale container...${NC}"
    docker stop veeam-mcp-wrapper 2>/dev/null || true
    docker rm veeam-mcp-wrapper 2>/dev/null || true
fi

# Start container
echo -e "${YELLOW}Starting container...${NC}"
docker compose up -d

echo -e "${GREEN}Container started${NC}"
echo ""
echo "Container status:"
docker compose ps

echo ""
echo -e "${GREEN}Veeam MCP Wrapper is running on http://localhost:${PORT}${NC}"
echo ""
echo "Useful commands:"
echo "  View logs:     docker compose logs -f"
echo "  Stop:          docker compose down"
echo "  Restart:       docker compose restart"
echo "  Rebuild:       ./start.sh --clean --rebuild"

# Follow logs if requested
if [ "$LOGS" = true ]; then
    echo ""
    echo -e "${YELLOW}Following container logs (Ctrl+C to exit)...${NC}"
    docker compose logs -f
fi
