import baseConfig from './base.mjs';

export default [
  ...baseConfig,
  {
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@es2/ui',
              message: 'apps/api must not import @es2/ui (docs/03 §2).',
            },
          ],
          patterns: [
            {
              group: ['@es2/ui/*', '**/apps/web/**', '**/apps/station/**', '**/apps/admin/**'],
              message: 'apps/api must not import @es2/ui or frontend apps (docs/03 §2).',
            },
          ],
        },
      ],
    },
  },
];
