/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { ttProxy } from './scripts/tt-proxy.ts'
import { wallsDevPlugin } from './scripts/vite-walls-plugin.ts'

// https://vite.dev/config/
export default defineConfig({
  // wallsDevPlugin: ?edit=walls 벽·문 편집 도구의 저장 통로(개발 서버 전용)
  plugins: [react(), wallsDevPlugin()],
  // /tt-api: TarkovTracker API 중계(개발 서버 전용, scripts/tt-proxy.ts)
  server: { proxy: ttProxy() },
  test: {
    globals: true,
  },
})
