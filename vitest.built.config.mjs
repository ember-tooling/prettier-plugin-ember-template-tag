import { fileURLToPath } from 'node:url';

import { defineConfig, mergeConfig } from 'vite';

import viteConfig from './vite.config.mjs';

const builtPlugin = fileURLToPath(
  new URL('dist/prettier-plugin-ember-template-tag.js', import.meta.url),
);

// Runs the formatting tests against the built package in dist/ instead of src/.
export default mergeConfig(
  viteConfig,
  defineConfig({
    resolve: {
      alias: [{ find: /^(\.\.\/)+src\/main\.js$/, replacement: builtPlugin }],
    },
  }),
);
