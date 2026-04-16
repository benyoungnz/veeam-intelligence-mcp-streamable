/**
 * Authentication middleware for the Veeam MCP Wrapper
 * Validates API key from request headers
 */

import type { Request, Response, NextFunction } from 'express';
import type { ServerConfig } from './config.js';

/**
 * Create authentication middleware
 * If apiKey is not configured, authentication is disabled
 */
export function createAuthMiddleware(config: ServerConfig) {
    return (req: Request, res: Response, next: NextFunction): void => {
        console.log(`[Auth] ${req.method} ${req.path}`);
        
        // If no API key configured, skip authentication
        if (!config.apiKey) {
            console.log('[Auth] No API key configured, skipping auth');
            next();
            return;
        }

        const headerName = config.apiKeyHeader.toLowerCase();
        const authHeader = req.headers[headerName] as string | undefined;
        console.log(`[Auth] Looking for header: ${headerName}, found: ${authHeader ? 'yes' : 'no'}`);

        if (!authHeader) {
            console.log('[Auth] REJECTED - missing auth header');
            res.status(401).json({
                jsonrpc: '2.0',
                error: {
                    code: -32001,
                    message: 'Authentication required',
                },
                id: null,
            });
            return;
        }

        // Support both "Bearer <token>" and raw token formats
        let token = authHeader;
        if (authHeader.toLowerCase().startsWith('bearer ')) {
            token = authHeader.slice(7);
        }

        if (token !== config.apiKey) {
            console.log('[Auth] REJECTED - invalid API key');
            res.status(401).json({
                jsonrpc: '2.0',
                error: {
                    code: -32001,
                    message: 'Invalid API key',
                },
                id: null,
            });
            return;
        }

        console.log('[Auth] OK');
        next();
    };
}

/**
 * Create CORS middleware
 */
export function createCorsMiddleware(config: ServerConfig) {
    return (req: Request, res: Response, next: NextFunction): void => {
        const origin = req.headers.origin;

        // Check if origin is allowed
        const isAllowed =
            config.corsOrigins.includes('*') || (origin && config.corsOrigins.includes(origin));

        if (isAllowed) {
            res.setHeader('Access-Control-Allow-Origin', origin || '*');
        }

        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, Mcp-Session-Id');
        res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id');

        // Handle preflight
        if (req.method === 'OPTIONS') {
            res.status(204).end();
            return;
        }

        next();
    };
}
