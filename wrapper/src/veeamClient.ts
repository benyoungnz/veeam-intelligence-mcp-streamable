/**
 * Veeam Client Factory
 * Creates ProductRestClient instances by importing directly from src/product/clients
 * This bypasses the env-var based settings.ts in the original code
 */

import { VoneRestClient } from '@veeam/product/clients/VoneRestClient.js';
import { VbrRestClient } from '@veeam/product/clients/VbrRestClient.js';
import { VspcRestClient } from '@veeam/product/clients/VspcRestClient.js';
import { ChatService } from '@veeam/services/chatService.js';
import type { ProductRestClient } from '@veeam/product/ProductRestClient.js';
import type { ProductRestClientConfig } from '@veeam/product/clients/types.js';
import type { ProductConfig, ProductType } from './config.js';

/**
 * Create a ProductRestClient for the given product configuration
 */
export function createProductClient(product: ProductConfig): ProductRestClient {
    const clientConfig: ProductRestClientConfig = {
        baseURL: product.webUrl,
        username: product.username,
        password: product.password,
        acceptSelfSignedCert: product.acceptSelfSignedCert,
    };

    switch (product.type) {
        case 'vone':
            return new VoneRestClient(clientConfig);
        case 'vbr':
            return new VbrRestClient(clientConfig);
        case 'vspc':
            return new VspcRestClient(clientConfig);
        default:
            throw new Error(`Unsupported product type: ${product.type}`);
    }
}

/**
 * Answer a question using the Veeam Intelligence service for a specific product
 */
export async function answerQuestion(
    product: ProductConfig,
    question: string,
    reportProgress: (message: string) => void | Promise<void> = () => {},
): Promise<{ message: string; artifacts: unknown[] }> {
    try {
        // Create client for this product
        await reportProgress(`Initializing client for ${product.displayName}...`);
        const client = createProductClient(product);

        // Set PRODUCT_NAME env var required by Socket.ts
        // This is used to construct the socket URL path
        process.env.PRODUCT_NAME = product.type;

        // Initialize chat service
        await reportProgress('Initializing Veeam Intelligence Service...');
        const chat = new ChatService(client);

        await reportProgress('Connecting to service...');
        await chat.initialize();

        // Send message and get response
        await reportProgress('Waiting for response from Veeam Intelligence...');
        const { message, artifacts } = await chat.sendMessage(question);
        await reportProgress('Response received, processing...');

        // Cleanup
        chat.disconnect();

        return { message, artifacts };
    } catch (error: unknown) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        throw new Error(`Error communicating with ${product.displayName}: ${errorMessage}`);
    }
}

/**
 * Get service info for a product to determine chatbot mode
 */
export async function getProductServiceInfo(product: ProductConfig) {
    const client = createProductClient(product);
    return client.getServiceInfo();
}

/**
 * Product type to human-readable name mapping
 */
export const ProductNames: Record<ProductType, string> = {
    vone: 'Veeam ONE',
    vbr: 'Veeam Backup & Replication',
    vspc: 'Veeam Service Provider Console',
};
