/// <reference types="vitest/config" />
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

function createBuildVersion(command: string, mode: string): { buildId: string; builtAt: string } {
  if (mode === 'test') {
    return {
      buildId: 'test-build',
      builtAt: '2026-01-01T00:00:00.000Z',
    };
  }
  const builtAt = new Date().toISOString();
  if (command !== 'build') {
    return {
      buildId: 'dev',
      builtAt,
    };
  }
  const stamp = builtAt.slice(0, 19).replace(/[:T-]/g, '');
  const commitSha = (process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.GITHUB_SHA ?? '').trim();
  const prefix = commitSha ? commitSha.slice(0, 10) : 'build';
  return {
    buildId: `${prefix}-${stamp}`,
    builtAt,
  };
}

function yakieumVersionPlugin(buildId: string, builtAt: string): Plugin {
  const payload = JSON.stringify({ buildId, builtAt }, null, 2);

  return {
    name: 'yakieum-version-manifest',
    configureServer(server) {
      server.middlewares.use('/version.json', (_req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store, max-age=0');
        res.end(payload);
      });
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${payload}\n`,
      });
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const { buildId, builtAt } = createBuildVersion(command, mode);

  return {
    plugins: [react(), tailwindcss(), yakieumVersionPlugin(buildId, builtAt)],
    define: {
      __APP_BUILD_ID__: JSON.stringify(buildId),
      __APP_BUILT_AT__: JSON.stringify(builtAt),
    },
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
    server: {
      host: true,
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://localhost:8080',
          // 브라우저의 Host와 Origin(localhost:5173)을 일치시켜 Spring CorsFilter가 Same-Origin으로 인식하도록 유지
          changeOrigin: false,
        },
      },
    },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: './src/test/setup.ts',
    },
  };
});
