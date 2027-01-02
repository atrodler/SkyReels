import path from 'path';
import { defineConfig, loadEnv, type Connect, type PreviewServer, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { tailwindV3Compat } from './scripts/tailwind-v3-compat.ts';
import { answerServerDomains, SERVER_DOMAINS_PATH } from './worker/serverDomains.ts';
import { trimLexiconsPlugin } from './scripts/trim-lexicons.ts';
import { visualizer } from 'rollup-plugin-visualizer';

/** What the Cloudflare worker answers online, for `npm run dev` and `npm run preview`. */
const serverDomains: Connect.NextHandleFunction = async (req, res, next) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname !== SERVER_DOMAINS_PATH) return next();
  const answer = await answerServerDomains(url);
  res.writeHead(answer.status, Object.fromEntries(answer.headers));
  res.end(await answer.text());
};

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
      // Bluesky's library without the parts of its API the app never calls (scripts/trim-lexicons.ts).
      trimLexiconsPlugin(),
      // The security policy in index.html allows no inline scripts; the dev server's live reload needs one.
      { name: 'dev-inline-scripts', apply: 'serve' as const,
        transformIndexHtml: (html: string) => html.replace("script-src  'self'", "script-src  'self' 'unsafe-inline'") },
      // The Android app asks the published app for the detector of "Check for AI" (services/aiGuess.ts).
      { name: 'app-host-policy', transformIndexHtml: (html: string) => (env.VITE_APP_HOST ? html.replace("connect-src 'self'", `connect-src 'self' https://${env.VITE_APP_HOST}`) : html) },
      { name: 'server-domains', configureServer: (server: ViteDevServer) => { server.middlewares.use(serverDomains); }, configurePreviewServer: (server: PreviewServer) => { server.middlewares.use(serverDomains); } },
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
        // alerts.html: the Android app's look for news while it is closed (src/alerts.ts).
        input: ['index.html', 'alerts.html'],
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
