/**
 * Dynamic tool registration for Veeam MCP Wrapper
 * Registers tools for each configured product
 */

import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { Config, ProductConfig } from './config.js';
import { answerQuestion, getProductServiceInfo } from './veeamClient.js';
import { ChatbotMode } from '@veeam/common/types.js';
import type { ServerNotification, ProgressNotification } from '@modelcontextprotocol/sdk/types.js';

/**
 * Tool description templates based on chatbot mode
 */
function getBasicModeDescription(productName: string): string {
    return `Use this tool to answer questions based on ${productName} documentation. To answer questions on product data, enable Advanced mode in the product settings.`;
}

function getAdvancedModeDescription(productName: string): string {
    return (
        `Use this tool whenever a request involves Veeam operational knowledge—health checks, alert triage, remediation steps, configuration advice, integrations, or runbooks—for ${productName}. ` +
        'It returns authoritative Veeam product guidance backed by internal telemetry and documented procedures. ' +
        'Preserve the user wording; forward questions verbatim so intent is not altered. ' +
        'Responses arrive as JSON with top-level "message" and "artifacts" fields; when an artifact has type "dataframe" treat it as tabular output and render it as a table.'
    );
}

/**
 * Register tools for all configured products
 */
export async function registerProductTools(server: McpServer, config: Config): Promise<void> {
    console.log(`Registering tools for ${config.products.length} product(s)...`);

    for (const product of config.products) {
        await registerToolForProduct(server, product);
    }

    console.log('All tools registered successfully');
}

/**
 * Register a tool for a single product
 */
async function registerToolForProduct(server: McpServer, product: ProductConfig): Promise<void> {
    const toolName = `veeam-${product.id}`;

    // Try to get service info to determine chatbot mode
    let description: string;
    let title: string;

    try {
        const serviceInfo = await getProductServiceInfo(product);

        if (serviceInfo.chatbotMode === ChatbotMode.Advanced) {
            description = getAdvancedModeDescription(product.displayName);
            title = `Ask ${product.displayName} (Advanced)`;
        } else {
            description = getBasicModeDescription(product.displayName);
            title = `Ask ${product.displayName} (Basic)`;
        }

        console.log(`  - ${toolName}: ${title} (mode: ${serviceInfo.chatbotMode})`);
    } catch (error) {
        // If we can't connect, use a generic description
        console.warn(`  - ${toolName}: Could not determine chatbot mode, using default description`);
        description = `Ask questions to ${product.displayName}. Connect to the Veeam Intelligence service to get answers based on documentation and product data.`;
        title = `Ask ${product.displayName}`;
    }

    server.registerTool(
        toolName,
        {
            title,
            description,
            inputSchema: {
                question: z.string().describe('Question to ask Veeam Intelligence'),
            },
            outputSchema: {
                message: z.string().describe('Answer from Veeam Intelligence'),
                artifacts: z.array(z.any()).describe('Artifacts from Veeam Intelligence'),
            },
        },
        async ({ question }, extra) => {
            // Extract progress token from request metadata
            const progressToken = extra._meta?.progressToken;
            let progressStep = 0;

            // Get session ID from server context if available
            const sessionId = extra.sessionId ?? 'unknown';

            // Create a progress reporter that sends MCP progress notifications
            const reportProgress = async (message: string) => {
                if (progressToken !== undefined) {
                    progressStep++;
                    const notification: ProgressNotification = {
                        method: 'notifications/progress',
                        params: {
                            progressToken,
                            progress: progressStep,
                            message,
                        },
                    };
                    await extra.sendNotification(notification as ServerNotification);
                }
                console.log(`[${toolName}] [session:${sessionId}] ${message}`);
            };

            const answer = await answerQuestion(product, question, reportProgress);

            return {
                content: [{ type: 'text', text: JSON.stringify(answer) }],
                structuredContent: answer,
            };
        },
    );
}

/**
 * Register a generic tool that lists available products
 */
export function registerListProductsTool(server: McpServer, config: Config): void {
    server.registerTool(
        'veeam-list-products',
        {
            title: 'List Available Veeam Products',
            description:
                'Lists all configured Veeam products that can be queried. Use this to discover which products are available.',
            inputSchema: {},
            outputSchema: {
                products: z.array(
                    z.object({
                        id: z.string(),
                        displayName: z.string(),
                        type: z.string(),
                        toolName: z.string(),
                    }),
                ),
            },
        },
        async () => {
            const products = config.products.map((p) => ({
                id: p.id,
                displayName: p.displayName,
                type: p.type,
                toolName: `veeam-${p.id}`,
            }));

            return {
                content: [
                    {
                        type: 'text',
                        text: `Available Veeam products:\n${products.map((p) => `- ${p.displayName} (tool: ${p.toolName})`).join('\n')}`,
                    },
                ],
                structuredContent: { products },
            };
        },
    );
}
