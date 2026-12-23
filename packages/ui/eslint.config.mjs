import baseConfig from '@es2/config/eslint/base';

export default [
  ...baseConfig,
  {
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@es2/db',
              message: 'packages/ui must never import @es2/db (docs/03 §2).',
            },
          ],
          patterns: [
            {
              group: ['@es2/db/*', '@prisma/*'],
              message: 'packages/ui must never import @es2/db or Prisma (docs/03 §2).',
            },
          ],
        },
      ],
    },
  },
];
