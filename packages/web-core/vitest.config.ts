// Same aliases as the app's Vite config (packages/local-web/vite.config.ts), so
// `pnpm test` can resolve `@/…` and `shared/…` imports.
import { fileURLToPath } from 'node:url';
// fileURLToPath, so a folder with spaces in its path still resolves.
const src = fileURLToPath(new URL('./src/', import.meta.url));
const shared = fileURLToPath(new URL('../../shared', import.meta.url));

export default {
  resolve: {
    alias: [
      { find: /^@\//, replacement: src },
      { find: /^shared\//, replacement: `${shared}/` },
    ],
  },
};
