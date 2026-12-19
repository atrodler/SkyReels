import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { tailwindV3Compat } from './scripts/tailwind-v3-compat.ts';
import { visualizer } from 'rollup-plugin-visualizer';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const analyze = env.ANALYZE === 'true';

  return {
    server: {
      port: 3000,
      strictPort: true,
      host: '0.0.0.0',
    },
    plugins: [
      react(),
      tailwindcss(),
      // The security policy in index.html allows no inline scripts; the dev server's live reload needs one.
      { name: 'dev-inline-scripts', apply: 'serve' as const,
        transformIndexHtml: (html: string) => html.replace("script-src  'self';", "script-src  'self' 'unsafe-inline';") },
      // Run `ANALYZE=true npm run build` to emit stats.html with a bundle treemap
      analyze && visualizer({
        filename: 'dist/stats.html',
        open: true,
        gzipSize: true,
        brotliSize: true,
        template: 'treemap',
      }),
    ].filter(Boolean),
    css: {
      postcss: { plugins: [tailwindV3Compat()] },
    },
    build: {
      // Tailwind already minifies its CSS; a second pass would round colours like rgb(255 255 255 / 0.05) to #ffffff0d.
      cssMinify: false,
      // Bluesky's library (vendor-atproto, ~900 kB) is one file on purpose; only warn above that.
      chunkSizeWarningLimit: 1000,
      rolldownOptions: {
        output: {
          // Libraries in their own files: they change rarely, so after an app update the phone keeps them cached
          // and downloads only the app's own code again.
          codeSplitting: {
            groups: [{
              name(id: string) {
                if (!id.includes('node_modules')) return null;
                // "Sign in with Bluesky" (services/oauth.ts) is loaded only when used: keep its packages out of the first files.
                if (/node_modules\/(@atproto\/(oauth-[a-z-]+|jwk[a-z-]*|did)|@atproto-labs)\//.test(id)) return null;
                if (/node_modules\/(@atproto|multiformats|zod|uint8arrays|@ipld|tlds|iso-datestring-validator|await-lock)\//.test(id)) return 'vendor-atproto';
                if (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@tanstack|idb-keyval|lucide-react)\//.test(id)) return 'vendor-react';
                return null;
              },
            }],
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, 'src'),
      }
    }
  };
});
