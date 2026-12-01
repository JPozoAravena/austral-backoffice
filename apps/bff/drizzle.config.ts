import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/features/**/infrastructure/*-table.ts',
  out: './drizzle',
});
