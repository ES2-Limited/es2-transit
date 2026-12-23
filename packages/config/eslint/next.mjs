import baseConfig from './base.mjs';
import globals from 'globals';

export default [
  ...baseConfig,
  {
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@es2/db',
              message: 'Next.js apps must never import @es2/db (Guardrail B2).',
            },
            {
              name: '@prisma/client',
              message: 'Next.js apps must never import @prisma/client (Guardrail B2).',
            },
            {
              name: 'prisma',
              message: 'Next.js apps must never import prisma (Guardrail B2).',
            },
          ],
          patterns: [
            {
              group: ['@es2/db/*', '@prisma/*', '**/apps/api/**', '../../api/**'],
              message: 'Next.js apps must not import database/Prisma or apps/api (Guardrail B2).',
            },
          ],
        },
      ],
    },
  },
];
