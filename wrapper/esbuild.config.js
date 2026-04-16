import * as esbuild from 'esbuild';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

// Plugin to intercept settings.ts imports and redirect to our shim
const settingsShimPlugin = {
    name: 'settings-shim',
    setup(build) {
        // Intercept @/config/settings imports from the parent src
        build.onResolve({ filter: /config\/settings/ }, (args) => {
            return {
                path: resolve(__dirname, 'src/shims/settings.ts'),
            };
        });
    },
};

await esbuild.build({
    entryPoints: ['src/index.ts'],
    bundle: true,
    platform: 'node',
    target: 'node24',
    format: 'esm',
    outdir: 'build',
    sourcemap: true,
    // Mark node_modules as external - they will be resolved at runtime
    packages: 'external',
    plugins: [settingsShimPlugin],
    alias: {
        // General aliases for veeam-intelligence-mcp src
        '@veeam': resolve(__dirname, '../veeam-intelligence-mcp/src'),
        '@': resolve(__dirname, '../veeam-intelligence-mcp/src'),
    },
    // Resolve modules from both wrapper and veeam-intelligence-mcp node_modules
    nodePaths: [
        resolve(__dirname, 'node_modules'),
        resolve(__dirname, '../veeam-intelligence-mcp/node_modules'),
    ],
    banner: {
        js: `
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
        `.trim(),
    },
});

console.log('Build complete');
