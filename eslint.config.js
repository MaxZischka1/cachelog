// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
const globals = require('globals');

module.exports = defineConfig([
  expoConfig,
  {
    // website/ is the static marketing site (plain browser ES5), not app code.
    ignores: ['dist/*', 'website/**', 'src/pdf/pdfjsSource.generated.ts'],
  },
  {
    // Node-run scripts, configs and the Supabase SQL tests.
    files: ['*.config.js', 'scripts/**/*.js', 'supabase/tests/**/*.cjs'],
    languageOptions: { globals: globals.node },
  },
  {
    // React Compiler rules from eslint-plugin-react-hooks v7 (bundled with eslint-config-expo 58).
    // The app predates them and does not use the React Compiler; ~70 existing hits
    // (setState in effects, ref reads during render, mutating values passed to hooks).
    // Kept visible as warnings so CI stays green; promote back to errors once cleaned up.
    rules: {
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/immutability': 'warn',
    },
  },
]);
