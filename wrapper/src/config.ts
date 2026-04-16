/**
 * Configuration management for the Veeam MCP Wrapper
 * Loads and validates configuration from JSON file or environment variables
 */

import { z } from 'zod';
import { readFileSync, existsSync } from 'fs';
import { resolve } from 'path';

// Product type enum
export const ProductType = z.enum(['vone', 'vbr', 'vspc']);
export type ProductType = z.infer<typeof ProductType>;

// Product configuration schema
export const ProductConfigSchema = z.object({
    id: z
        .string()
        .min(1)
        .regex(/^[a-z0-9-]+$/, 'ID must be lowercase alphanumeric with hyphens'),
    displayName: z.string().min(1),
    type: ProductType,
    webUrl: z.url(),
    username: z.string().min(1),
    password: z.string().min(1),
    acceptSelfSignedCert: z.boolean().default(false),
});

export type ProductConfig = z.infer<typeof ProductConfigSchema>;

// Server configuration schema
export const ServerConfigSchema = z.object({
    port: z.number().int().min(1).max(65535).default(3000),
    host: z.string().default('0.0.0.0'),
    apiKey: z.string().min(1).optional(),
    apiKeyHeader: z.string().default('Authorization'),
    corsOrigins: z.array(z.string()).default(['*']),
});

export type ServerConfig = z.infer<typeof ServerConfigSchema>;

// Full configuration schema
export const ConfigSchema = z.object({
    server: ServerConfigSchema.default({}),
    products: z.array(ProductConfigSchema).min(1, 'At least one product must be configured'),
});

export type Config = z.infer<typeof ConfigSchema>;

// Product display names mapping
export const ProductDisplayNames: Record<ProductType, string> = {
    vone: 'Veeam ONE',
    vbr: 'Veeam Backup & Replication',
    vspc: 'Veeam Service Provider Console',
};

/**
 * Load configuration from file or environment
 */
export function loadConfig(): Config {
    // Try loading from CONFIG_FILE env var or default locations
    const configPaths = [
        process.env.CONFIG_FILE,
        resolve(process.cwd(), 'config.json'),
        resolve(process.cwd(), 'wrapper.config.json'),
    ].filter(Boolean) as string[];

    let configData: unknown = null;

    for (const configPath of configPaths) {
        if (existsSync(configPath)) {
            try {
                const content = readFileSync(configPath, 'utf-8');
                configData = JSON.parse(content);
                console.log(`Loaded configuration from: ${configPath}`);
                break;
            } catch (err) {
                console.warn(`Failed to parse config file ${configPath}:`, err);
            }
        }
    }

    // If no config file, try building from environment variables
    if (!configData) {
        configData = buildConfigFromEnv();
    }

    if (!configData) {
        throw new Error(
            'No configuration found. Provide a config.json file or set environment variables.',
        );
    }

    // Validate and parse configuration
    try {
        return ConfigSchema.parse(configData);
    } catch (err) {
        if (err instanceof z.ZodError) {
            const messages = err.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`);
            throw new Error(`Configuration validation failed:\n${messages.join('\n')}`);
        }
        throw err;
    }
}

/**
 * Build configuration from environment variables
 * Supports format: VEEAM_PRODUCT_1_TYPE, VEEAM_PRODUCT_1_URL, etc.
 */
function buildConfigFromEnv(): Config | null {
    const products: ProductConfig[] = [];

    // Check for numbered product configurations
    for (let i = 1; i <= 10; i++) {
        const prefix = `VEEAM_PRODUCT_${i}_`;
        const type = process.env[`${prefix}TYPE`];

        if (!type) continue;

        const product: ProductConfig = {
            id: process.env[`${prefix}ID`] || `product-${i}`,
            displayName: process.env[`${prefix}DISPLAY_NAME`] || ProductDisplayNames[type as ProductType] || type,
            type: type as ProductType,
            webUrl: process.env[`${prefix}URL`] || '',
            username: process.env[`${prefix}USERNAME`] || '',
            password: process.env[`${prefix}PASSWORD`] || '',
            acceptSelfSignedCert: process.env[`${prefix}ACCEPT_SELF_SIGNED_CERT`]?.toLowerCase() === 'true',
        };

        products.push(product);
    }

    if (products.length === 0) {
        return null;
    }

    return {
        server: {
            port: parseInt(process.env.PORT || '3000', 10),
            host: process.env.HOST || '0.0.0.0',
            apiKey: process.env.API_KEY,
            apiKeyHeader: process.env.API_KEY_HEADER || 'Authorization',
            corsOrigins: process.env.CORS_ORIGINS?.split(',') || ['*'],
        },
        products,
    };
}

/**
 * Validate product IDs are unique
 */
export function validateProductIds(config: Config): void {
    const ids = config.products.map((p) => p.id);
    const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);

    if (duplicates.length > 0) {
        throw new Error(`Duplicate product IDs found: ${[...new Set(duplicates)].join(', ')}`);
    }
}
