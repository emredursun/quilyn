import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['_site/', 'coverage/', 'data/', 'data_backup*/', 'learn/', 'core/interactives/', 'logs/'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2022 },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }],
    },
  },
  {
    files: ['core/js/**/*.js', 'tools/**/*.js', 'scripts/qa/**/*.js'],
    // PegaQuiz is defined by quiz-engine.js, which index.html loads before its users.
    languageOptions: { sourceType: 'script', globals: { ...globals.browser, PegaQuiz: 'readonly' } },
  },
  { files: ['sw.js'], languageOptions: { sourceType: 'script', globals: globals.serviceworker } },
  { files: ['**/*.mjs'], languageOptions: { sourceType: 'module', globals: globals.node } },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node, ...globals.browser } },
  },
];
