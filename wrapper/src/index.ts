/**
 * Veeam Intelligence MCP Wrapper
 * HTTP server with Streamable HTTP transport for multi-product support
 */

import { randomUUID } from 'node:crypto';
import express from 'express';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { loadConfig, validateProductIds, type Config } from './config.js';
import { createAuthMiddleware, createCorsMiddleware } from './auth.js';
import { registerProductTools, registerListProductsTool } from './tools.js';

// Store active transports for session management
const transports: Record<string, StreamableHTTPServerTransport> = {};

/**
 * Create and configure the MCP server with tools
 */
async function createMcpServer(config: Config): Promise<McpServer> {
    const server = new McpServer({
        name: 'Veeam Intelligence Wrapper',
        version: '1.0.0',
    });

    // Register the list products tool
    registerListProductsTool(server, config);

    // Register tools for each product
    await registerProductTools(server, config);

    return server;
}

/**
 * Main entry point
 */
async function main(): Promise<void> {
    console.log('Starting Veeam Intelligence MCP Wrapper...');

    // Load and validate configuration
    let config: Config;
    try {
        config = loadConfig();
        validateProductIds(config);
    } catch (error) {
        console.error('Configuration error:', error instanceof Error ? error.message : error);
        process.exit(1);
    }

    console.log(`Configured products: ${config.products.map((p) => p.id).join(', ')}`);

    // Create the MCP server (we'll create new instances per session for stateful mode)
    // For the initial tool registration check, create a temporary server
    const templateServer = await createMcpServer(config);

    // Create Express app
    const app = express();

    // Apply middleware
    app.use(createCorsMiddleware(config.server));
    app.use(express.json());
    app.use(createAuthMiddleware(config.server));

    // Health check endpoint
    app.get('/health', (_req, res) => {
        res.json({
            status: 'healthy',
            products: config.products.map((p) => ({
                id: p.id,
                displayName: p.displayName,
                type: p.type,
            })),
        });
    });

    // MCP endpoint with session management
    app.post('/mcp', async (req, res) => {
        const sessionId = req.headers['mcp-session-id'] as string | undefined;

        // Debug logging - only log request body for tool calls
        console.log('\n--- Incoming POST /mcp ---');
        console.log('Session ID header:', sessionId || '(none)');
        if (req.body?.method === 'tools/call') {
            console.log('Request body:', JSON.stringify(req.body, null, 2));
        }
        console.log('Active sessions:', Object.keys(transports));
        console.log('----------------------------\n');

        try {
            // If we have an existing session, reuse the transport
            if (sessionId && transports[sessionId]) {
                const transport = transports[sessionId];
                await transport.handleRequest(req, res, req.body);
                return;
            }

            // For new sessions, create new transport and server
            if (!sessionId && isInitializeRequest(req.body)) {
                // Create transport with sessionIdGenerator callback
                // The transport will call this to generate the session ID
                // and will set the Mcp-Session-Id response header automatically
                const transport = new StreamableHTTPServerTransport({
                    sessionIdGenerator: () => randomUUID(),
                    onsessioninitialized: (newSessionId) => {
                        // Store the transport AFTER the session is initialized
                        transports[newSessionId] = transport;
                        console.log(`Session initialized and stored: ${newSessionId}`);
                    },
                });

                // Clean up transport when closed
                transport.onclose = () => {
                    const sid = transport.sessionId;
                    if (sid && transports[sid]) {
                        delete transports[sid];
                        console.log(`Session closed and removed: ${sid}`);
                    }
                };

                // Create a new MCP server for this session
                const server = await createMcpServer(config);
                await server.connect(transport);
                await transport.handleRequest(req, res, req.body);
                return;
            }

            // Invalid request - no valid session ID for non-init request
            res.status(400).json({
                jsonrpc: '2.0',
                error: {
                    code: -32600,
                    message: 'Invalid request: missing session ID or not an initialization request',
                },
                id: null,
            });
        } catch (error) {
            console.error('Error handling MCP request:', error);
            res.status(500).json({
                jsonrpc: '2.0',
                error: {
                    code: -32603,
                    message: error instanceof Error ? error.message : 'Internal error',
                },
                id: null,
            });
        }
    });

    // Session cleanup endpoint
    app.delete('/mcp', (req, res) => {
        const sessionId = req.headers['mcp-session-id'] as string | undefined;
        console.log('\n--- Incoming DELETE /mcp ---');
        console.log('Session ID header:', sessionId || '(none)');
        console.log('----------------------------\n');

        if (sessionId && transports[sessionId]) {
            delete transports[sessionId];
            console.log(`Session terminated: ${sessionId}`);
            res.status(204).end();
        } else {
            res.status(404).json({
                jsonrpc: '2.0',
                error: {
                    code: -32600,
                    message: 'Session not found',
                },
                id: null,
            });
        }
    });

    // Start the server
    const { port, host } = config.server;
    app.listen(port, host, () => {
        console.log(`\nVeeam Intelligence MCP Wrapper running at http://${host}:${port}`);
        console.log(`MCP endpoint: POST http://${host}:${port}/mcp`);
        console.log(`Health check: GET http://${host}:${port}/health`);

        if (config.server.apiKey) {
            console.log(`Authentication: Required (${config.server.apiKeyHeader} header)`);
        } else {
            console.log('Authentication: Disabled (no API key configured)');
        }

        console.log('\nRegistered tools:');
        console.log('  - veeam-list-products');
        config.products.forEach((p) => {
            console.log(`  - veeam-${p.id}`);
        });
    });

    // Graceful shutdown
    process.on('SIGTERM', () => {
        console.log('\nShutting down...');
        Object.keys(transports).forEach((key) => delete transports[key]);
        process.exit(0);
    });

    process.on('SIGINT', () => {
        console.log('\nShutting down...');
        Object.keys(transports).forEach((key) => delete transports[key]);
        process.exit(0);
    });
}

// Run the server
main().catch((error) => {
    console.error('Fatal error:', error);
    process.exit(1);
});
