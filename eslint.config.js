import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['site/data/**', 'data/**', 'site/vendor/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    // The page: ES modules in the browser, with no build step.
    files: ['site/js/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.browser },
  },
  {
    // Tooling and tests run in Node. Functions they send to Chrome with evaluate() run in the
    // page, so both sets of globals are known.
    files: ['eslint.config.js', 'tools/**/*.mjs', 'tests/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser },
    },
  },
  {
    files: ['collect/**/*.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.node },
  },
];
