import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { createGroqMiddleware } from './server/groq.mjs';
export default defineConfig(function (_a) {
    var mode = _a.mode;
    var env = loadEnv(mode, '.', 'GROQ_');
    var middleware = createGroqMiddleware({ apiKey: env.GROQ_API_KEY, model: env.GROQ_VISION_MODEL || undefined,
        minIntervalMs: env.GROQ_MIN_INTERVAL_MS === undefined ? undefined : Number(env.GROQ_MIN_INTERVAL_MS) });
    var groq = { name: 'pcb-groq', configureServer: function (server) { server.middlewares.use(middleware); }, configurePreviewServer: function (server) { server.middlewares.use(middleware); } };
    return { plugins: [react(), groq], test: { environment: 'jsdom' } };
});
