import baseConfig from '@es2/config/eslint/base';

export default [
  ...baseConfig,
  {
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@es2/*', '!zod'],
              message: 'packages/contracts may only import zod (docs/03 §2).',
            },
          ],
        },
      ],
    },
  },
];
