/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import path from 'path'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  // Porta fixa: a API (App:PublicBaseUrl) usa-a para o regresso do Stripe e os links dos emails.
  server: { port: 3000, strictPort: true },
  test: {
    environment: 'node',
    include: ['src/**/*.{test,spec}.ts'],
  },
})
