/**
 * Settings shim for the wrapper
 * This replaces the original settings.ts to avoid parsing env vars at import time.
 * The wrapper uses config.json instead of environment variables.
 */

import { z } from 'zod';

const Product = {
    vbr: 'Veeam Backup & Replication',
    vone: 'Veeam One',
    vspc: 'Veeam Service Provider Console',
} as const;

type ProductCode = keyof typeof Product;

export function getProductCode(): ProductCode {
    return (process.env.PRODUCT_NAME as ProductCode) || 'vbr';
}

export function getProductName(): string {
    return Product[getProductCode()];
}

export const ProductCodeEnum = z.enum(['vbr', 'vone', 'vspc']);

// Empty settings object - the wrapper doesn't use these (it uses config.json)
// This shim exists to prevent the original settings.ts from running parseSettings()
export const settings = {
    PRODUCT_NAME: process.env.PRODUCT_NAME || '',
    WEB_URL: process.env.WEB_URL || '',
    ADMIN_USERNAME: process.env.ADMIN_USERNAME || '',
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || '',
    ACCEPT_SELF_SIGNED_CERT: false,
};
