import { defineConfig } from 'vitest/config';
import { loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createGroqMiddleware } from './server/groq.mjs';

export default defineConfig(({mode})=>{
  const env=loadEnv(mode,'.','GROQ_');
  const middleware=createGroqMiddleware({apiKey:env.GROQ_API_KEY,model:env.GROQ_VISION_MODEL||undefined,
    minIntervalMs:env.GROQ_MIN_INTERVAL_MS===undefined?undefined:Number(env.GROQ_MIN_INTERVAL_MS)});
  const groq:Plugin={name:'pcb-groq',configureServer(server){server.middlewares.use(middleware);},configurePreviewServer(server){server.middlewares.use(middleware);}};
  return {plugins:[react(),groq],test:{environment:'jsdom'}};
});
