import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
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
      // Run `ANALYZE=true npm run build` to emit stats.html with a bundle treemap
      analyze && visualizer({
        filename: 'dist/stats.html',
        open: true,
        gzipSize: true,
        brotliSize: true,
        template: 'treemap',
      }),
    ].filter(Boolean),
    build: {
      rollupOptions: {
        output: {
          // Libraries in their own files: they change rarely, so after an app update the phone keeps them cached
          // and downloads only the app's own code again.
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return;
            if (/node_modules\/(@atproto|multiformats|zod|uint8arrays|@ipld|tlds|iso-datestring-validator|await-lock)\//.test(id)) return 'vendor-atproto';
            if (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom|@tanstack|idb-keyval|lucide-react)\//.test(id)) return 'vendor-react';
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      }
    }
  };
});
