import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

export default tseslint.config(
  // CRA 빌드처럼 앱 코드만 검사한다 (테스트는 제외)
  { ignores: ['build', 'src/**/__tests__/**', 'src/**/*.test.*'] },
  {
    files: ['src/**/*.{ts,tsx}'],
    languageOptions: { parser: tseslint.parser, globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'axios',
              message: "❌ Direct axios import is not allowed. Use 'services/apiClient' for authenticated APIs.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/services/apiClient.ts', 'src/services/authService.ts', 'src/**/OriginWord/kanjiDataFilter.ts'],
    rules: { 'no-restricted-imports': 'off' },
  }
);
