/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { wallsDevPlugin } from './scripts/vite-walls-plugin.ts'

// https://vite.dev/config/
export default defineConfig({
  base: process.env.CF_PAGES === '1' ? '/route/' : '/',
  // wallsDevPlugin: ?edit=walls 벽·문 편집 도구의 저장 통로(개발 서버 전용)
  plugins: [react(), wallsDevPlugin()],
  test: {
    globals: true,
  },
})
