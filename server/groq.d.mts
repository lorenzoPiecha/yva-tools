import type { Connect } from 'vite';
export function createGroqMiddleware(options?: {apiKey?:string;model?:string;fetchImpl?:typeof fetch;minIntervalMs?:number}): Connect.NextHandleFunction;
