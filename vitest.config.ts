import { defineConfig } from 'vitest/config';

// Unit tests (`npm run test:unit`): pure functions, in Node, no browser. The screens are
// tested by Playwright (`npm run test:ui`); its files end in .spec.ts, these in .unit.ts(x).
export default defineConfig({
    resolve: { alias: { '@': import.meta.dirname } },
    test: { include: ['tests/unit/**/*.unit.{ts,tsx}'], environment: 'node' },
});
