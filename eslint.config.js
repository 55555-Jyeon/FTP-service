import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'scripts'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  jsxA11y.flatConfigs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      // 일부 effect는 의도적으로 의존성을 좁혀 둔다(주석 참고)
      'react-hooks/exhaustive-deps': 'off',
      // 버리는 값은 _ 로 시작한다
      '@typescript-eslint/no-unused-vars': ['error', { varsIgnorePattern: '^_', argsIgnorePattern: '^_' }],
    },
  },
  // 서버 함수는 외부 응답을 검사하기 전까지 any로 받는다
  { files: ['api/**/*.ts'], rules: { '@typescript-eslint/no-explicit-any': 'off' } },
);
