import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  base: "/chatbot/",
  plugins: [react()],
  server: {
    proxy: {
      '/nl-query-agent': {
        target: 'http://34.193.44.141:8081',
        changeOrigin: true,
        timeout: 300000,
        proxyTimeout: 300000,
      },
      '/bt': {
        target: 'http://34.193.44.141:8081',
        changeOrigin: true,
        timeout: 300000,
        proxyTimeout: 300000,
      },
      '/health': {
        target: 'http://34.193.44.141:8081',
        changeOrigin: true,
        timeout: 300000,
        proxyTimeout: 300000,
      }
    }
  }
})
