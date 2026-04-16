# Veeam Intelligence MCP Wrapper

HTTP server wrapper for the Veeam Intelligence MCP server with **Streamable HTTP transport** and multi-product support.

## Features

- **Modern Transport**: Uses Streamable HTTP transport (not deprecated SSE)
- **Multi-Product Support**: Configure multiple Veeam products (vone, vbr, vspc) in a single server
- **Session Management**: Stateful sessions with proper cleanup
- **Header Authentication**: Optional API key authentication via configurable header
- **Zero Modifications**: Imports from `src/` without modifying original code

## Quick Start

### 1. Install Dependencies

```bash
cd wrapper
npm install
```

### 2. Configure Products

Copy the example configuration and edit it:

```bash
cp config.example.json config.json
```

Edit `config.json` with your Veeam product details:

```json
{
    "server": {
        "port": 3000,
        "apiKey": "your-secret-api-key"
    },
    "products": [
        {
            "id": "vone-prod",
            "displayName": "Veeam ONE (Production)",
            "type": "vone",
            "webUrl": "https://vone.example.com:1239/",
            "username": "domain\\username",
            "password": "your-password",
            "acceptSelfSignedCert": true
        }
    ]
}
```

### 3. Build and Run

```bash
npm run build
npm start
```

Or for development:

```bash
npm run dev
```

## Configuration

### Server Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `port` | number | 3000 | HTTP server port |
| `host` | string | "0.0.0.0" | HTTP server host |
| `apiKey` | string | - | Optional API key for authentication |
| `apiKeyHeader` | string | "Authorization" | Header name for API key |
| `corsOrigins` | string[] | ["*"] | Allowed CORS origins |

### Product Options

| Option | Type | Required | Description |
|--------|------|----------|-------------|
| `id` | string | Yes | Unique identifier (lowercase, alphanumeric, hyphens) |
| `displayName` | string | Yes | Human-readable name |
| `type` | string | Yes | Product type: `vone`, `vbr`, or `vspc` |
| `webUrl` | string | Yes | Product web UI URL |
| `username` | string | Yes | Admin username |
| `password` | string | Yes | Admin password |
| `acceptSelfSignedCert` | boolean | No | Accept self-signed certificates (default: false) |

### Environment Variable Configuration

Alternatively, configure via environment variables:

```bash
# Server config
PORT=3000
HOST=0.0.0.0
API_KEY=your-secret-key

# Product 1
VEEAM_PRODUCT_1_ID=vone-prod
VEEAM_PRODUCT_1_TYPE=vone
VEEAM_PRODUCT_1_DISPLAY_NAME=Veeam ONE
VEEAM_PRODUCT_1_URL=https://vone.example.com:1239/
VEEAM_PRODUCT_1_USERNAME=admin
VEEAM_PRODUCT_1_PASSWORD=password
VEEAM_PRODUCT_1_ACCEPT_SELF_SIGNED_CERT=true

# Product 2
VEEAM_PRODUCT_2_ID=vbr-prod
VEEAM_PRODUCT_2_TYPE=vbr
# ... etc
```

## API Endpoints

### `POST /mcp`

MCP Streamable HTTP endpoint. Handles JSON-RPC requests.

**Headers:**
- `Authorization: Bearer <api-key>` (if authentication enabled)
- `Mcp-Session-Id: <session-id>` (for subsequent requests)
- `Content-Type: application/json`

### `DELETE /mcp`

Terminate a session.

**Headers:**
- `Mcp-Session-Id: <session-id>`

### `GET /health`

Health check endpoint. Returns configured products.

## Available Tools

The server dynamically registers tools based on configuration:

- `veeam-list-products` - Lists all configured products
- `veeam-{product-id}` - Ask questions to a specific product

For example, with the config above:
- `veeam-vone-prod` - Ask Veeam ONE
- `veeam-vbr-prod` - Ask Backup & Replication

## Client Configuration

### Claude Desktop / Warp

Add to your MCP client configuration:

```json
{
    "mcpServers": {
        "veeam-intelligence": {
            "url": "http://localhost:3000/mcp",
            "transport": "streamable-http",
            "headers": {
                "Authorization": "Bearer your-api-key"
            }
        }
    }
}
```

### Programmatic Client

```typescript
import { Client } from '@modelcontextprotocol/client';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/client-streamablehttp';

const transport = new StreamableHTTPClientTransport({
    url: 'http://localhost:3000/mcp',
    headers: {
        'Authorization': 'Bearer your-api-key'
    }
});

const client = new Client({ name: 'my-client', version: '1.0.0' });
await client.connect(transport);

// List available tools
const tools = await client.listTools();

// Call a tool
const result = await client.callTool('veeam-vone-prod', {
    question: 'What alerts are currently active?'
});
```

## Docker

The wrapper includes Docker Compose support for easy deployment.

### Quick Start with Docker

```bash
# Copy and configure
cp config.example.json config.json
# Edit config.json with your Veeam product details

# Build and start (first time)
./start.sh --clean

# Or with logs
./start.sh --clean --logs
```

### Start Script Options

The `start.sh` script provides convenient container management:

| Option | Short | Description |
|--------|-------|-------------|
| `--rebuild` | `-r` | Force rebuild of the Docker image |
| `--clean` | `-c` | Full cleanup (stop, remove container/image, prune) then rebuild |
| `--logs` | `-l` | Follow container logs after starting |
| `--help` | `-h` | Show help message |

**Examples:**

```bash
# Just start (uses existing image)
./start.sh

# Force rebuild without full cleanup
./start.sh --rebuild

# Full clean rebuild with log output
./start.sh -c -r -l

# Stop the container
./stop.sh
```

### Configuration Changes

The `config.json` file is mounted as a volume, so you can edit it and restart:

```bash
# Edit config.json, then:
docker compose restart
```

### Manual Docker Commands

```bash
# Build
docker compose build

# Start
docker compose up -d

# View logs
docker compose logs -f

# Stop
docker compose down

# Rebuild from scratch
docker compose build --no-cache
```

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    MCP Client                                │
│              (Claude, Warp, etc.)                           │
└─────────────────────┬───────────────────────────────────────┘
                      │ HTTP POST /mcp
                      │ Authorization: Bearer <key>
                      ▼
┌─────────────────────────────────────────────────────────────┐
│                 Wrapper Server                               │
│  ┌─────────────────────────────────────────────────────┐   │
│  │              Express + Auth Middleware               │   │
│  └─────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────┐   │
│  │         NodeStreamableHTTPServerTransport           │   │
│  └─────────────────────────────────────────────────────┘   │
│  ┌─────────────────────────────────────────────────────┐   │
│  │                   McpServer                          │   │
│  │  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐   │   │
│  │  │veeam-vone-* │ │veeam-vbr-* │ │veeam-vspc-* │   │   │
│  │  └─────────────┘ └─────────────┘ └─────────────┘   │   │
│  └─────────────────────────────────────────────────────┘   │
└─────────────────────┬───────────────────────────────────────┘
                      │ Imports from src/
                      ▼
┌─────────────────────────────────────────────────────────────┐
│                  Original src/ Code                         │
│  VoneRestClient, VbrRestClient, VspcRestClient, ChatService │
└─────────────────────────────────────────────────────────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────────┐
│              Veeam Products                                  │
│  Veeam ONE    │   Veeam B&R    │   Veeam VSPC              │
└─────────────────────────────────────────────────────────────┘
```

## License

MIT - See LICENSE in parent directory.
