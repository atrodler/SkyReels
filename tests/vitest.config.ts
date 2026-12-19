import path from 'node:path';
import { defineConfig } from 'vitest/config';

// Lives in tests/ with the rest of the testing setup (2026-12-19); the app's folder is one up.
const ROOT = path.resolve(import.meta.dirname, '..');

// Unit tests (`npm run test:unit`): pure functions, in Node, no browser. The screens are
// tested by Playwright (`npm run test:ui`); its files end in .spec.ts, these in .unit.ts(x).
export default defineConfig({
    root: ROOT,
    resolve: { alias: { '@': path.join(ROOT, 'src') } },
    test: { include: ['tests/unit/**/*.unit.{ts,tsx}'], environment: 'node' },
});
