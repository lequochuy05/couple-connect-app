const js = require('@eslint/js');
const tseslint = require('typescript-eslint');

module.exports = [
  {
    ignores: [
      'node_modules/**',
      '.expo/**',
      'dist/**',
      'build/**',
      'android/**',
      'ios/**',
      'modules/**/build/**',
      'modules/**/.cxx/**',
      'eslint.config.js',
      'jest.config.js',
      'metro.config.js',
      'tailwind.config.js',
      'babel.config.js',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/domain/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['react', 'react-native', 'react-native-*'], message: 'Domain layer must stay pure TypeScript (no React/RN).' },
            { group: ['expo', 'expo-*', '@expo/*'], message: 'Domain layer must not depend on Expo.' },
            { group: ['axios', 'zustand', 'zod', '@tanstack/*'], message: 'Domain layer must not depend on UI/HTTP/storage libraries.' },
            { group: ['**/data/**', '**/infrastructure/**', '**/presentation/**', '@/data/*', '@/infrastructure/*', '@/presentation/*'], message: 'Domain layer cannot import outer layers.' },
          ],
        },
      ],
    },
  },
  {
    files: ['src/presentation/**/*.ts', 'src/presentation/**/*.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['axios', 'expo-sqlite', 'expo-secure-store'], message: 'Presentation layer must not call DB/HTTP/SecureStore directly.' },
            { group: ['**/infrastructure/**', '@/infrastructure/*', '**/data/**', '@/data/*'], message: 'Presentation layer must depend on domain/usecases via hooks/DI, never data or infrastructure directly.' },
          ],
        },
      ],
    },
  },
];
