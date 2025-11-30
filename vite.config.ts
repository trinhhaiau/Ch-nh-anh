import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  // Load environment variables based on the current mode (development, production, etc.)
  // The third argument '' means load all env vars regardless of prefix (e.g. API_KEY)
  const env = loadEnv(mode, '.', '');

  return {
    plugins: [react()],
    define: {
      // Polyfill process.env.API_KEY for the client-side code
      'process.env.API_KEY': JSON.stringify(env.API_KEY),
    },
  };
});