// Local UI check with generated data instead of Firebase (see .harness/). Not used by build or deploy.
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
const at = (f) => fileURLToPath(new URL(f, import.meta.url));
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { 'firebase/firestore': at('./.harness/firestore.js'), 'firebase/app': at('./.harness/other.js'), 'firebase/auth': at('./.harness/other.js'), 'firebase/functions': at('./.harness/other.js') } },
  server: { port: 5199, strictPort: true },
  cacheDir: 'node_modules/.vite-harness',
});
