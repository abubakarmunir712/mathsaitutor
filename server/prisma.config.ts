import { defineConfig, env } from 'prisma/config';

// The single .env lives at the repo root; in Docker the variables come from the environment.
try {
  process.loadEnvFile('../.env');
} catch {
  /* no .env file — rely on process env */
}

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx src/seed/seed.ts',
  },
  datasource: { url: env('DATABASE_URL') },
});
