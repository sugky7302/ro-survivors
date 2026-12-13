import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'node',
    include: ['src/{engine,game}/**/*.{spec,test}.ts'],
    passWithNoTests: false,
  },
});
