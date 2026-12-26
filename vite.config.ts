import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { version } from './package.json' with { type: 'json' };

export default defineConfig({ base: './', define: { __VERSION__: JSON.stringify(version.replace(/\.0$/, '')) }, plugins: [react()], build: { chunkSizeWarningLimit: 1200 } });
