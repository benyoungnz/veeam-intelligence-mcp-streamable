# Veeam Intelligence MCP Streamable Wrapper

An HTTP wrapper for the [Veeam Intelligence MCP Server](https://github.com/veeam-ai/veeam-mcp-server) with multi-product support, session management, and optional API key authentication.

### Why does this exist?

The official Veeam Intelligence MCP Server runs over **stdio**, which works great for local desktop clients but limits where and how it can be consumed. This wrapper bridges that gap by exposing the same capabilities over **Streamable HTTP** — a transport that a much broader range of clients and platforms support natively.

This opens up scenarios that stdio simply can't support:

- **More MCP clients** — any client that speaks Streamable HTTP can connect without needing local process execution
- **Cloud & remote platforms** — when securely exposed or routed (e.g. via a reverse proxy, VPN, or private endpoint), the server can be reached from cloud-hosted agents and automation platforms
- **Microsoft 365 Copilot Studio** — connect Veeam intelligence directly into Copilot Studio actions and agents
- **Centralised multi-product access** — a single endpoint covering multiple Veeam environments (ONE, VBR, VSPC), rather than managing separate local processes per product

## Prerequisites

- Docker and Docker Compose
- The Veeam Intelligence MCP Server source code (see below)

## Setup

### 1. Clone the Veeam Intelligence MCP Server

The wrapper imports directly from the Veeam Intelligence MCP source code. Clone it into the `veeam-intelligence-mcp` directory:

```bash
git clone https://github.com/veeam-ai/veeam-mcp-server veeam-intelligence-mcp
```

### 2. Configure Your Products

Copy the example configuration and edit it with your Veeam product details:

```bash
cp config.example.json config.json
```

Edit `config.json`:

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
        },
        {
            "id": "vbr-prod",
            "displayName": "Backup & Replication (Production)",
            "type": "vbr",
            "webUrl": "https://vbr.example.com/",
            "username": "domain\\username",
            "password": "your-password",
            "acceptSelfSignedCert": true
        }
    ]
}
```

> **Note:** `config.json` is gitignored to protect your credentials. Never commit it.

### 3. Start the Server

```bash
# First run (builds the Docker image)
./start.sh --clean

# Subsequent runs
./start.sh

# With live log output
./start.sh --logs
```

The MCP server will be available at `http://localhost:3000`.

### 4. Stop the Server

```bash
./stop.sh
```

## Start Script Options

| Option | Short | Description |
|--------|-------|-------------|
| `--rebuild` | `-r` | Force rebuild of the Docker image |
| `--clean` | `-c` | Full cleanup (stop + remove container/image) then rebuild |
| `--logs` | `-l` | Follow container logs after starting |
| `--help` | `-h` | Show help |

## MCP Client Configuration

### Claude Desktop / Warp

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

## Project Structure

```
.
├── config.example.json          # Example wrapper configuration (copy to config.json)
├── config.json                  # Your configuration with credentials (gitignored)
├── docker-compose.yml           # Docker Compose for the wrapper
├── start.sh                     # Start the Docker container
├── stop.sh                      # Stop the Docker container
├── wrapper/                     # HTTP wrapper source code
│   ├── src/
│   │   ├── index.ts             # Express server + MCP endpoint
│   │   ├── config.ts            # Configuration loading & validation
│   │   ├── auth.ts              # API key authentication middleware
│   │   ├── tools.ts             # MCP tool registration
│   │   └── veeamClient.ts       # Veeam product client factory
│   ├── Dockerfile
│   └── README.md                # Detailed wrapper documentation
└── veeam-intelligence-mcp/      # Veeam Intelligence MCP Server (git clone here)
    └── (cloned from https://github.com/veeam-ai/veeam-mcp-server)
```

## Available Tools

Once running, the server exposes these MCP tools:

- `veeam-list-products` — Lists all configured products
- `veeam-{product-id}` — Ask a natural language question to a specific product

For example, with the config above: `veeam-vone-prod`, `veeam-vbr-prod`.

## License

MIT

---

Made with ❤️ by [Ben Young](https://github.com/benyoungnz) — for the good of AI and Veeam!
