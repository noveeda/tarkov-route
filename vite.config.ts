/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { gameLogDevPlugin } from './scripts/vite-game-log-plugin.ts'
import { ttProxy } from './scripts/tt-proxy.ts'
import { wallsDevPlugin } from './scripts/vite-walls-plugin.ts'

// https://vite.dev/config/
export default defineConfig({
  // wallsDevPlugin: ?edit=walls 벽·문 편집 도구의 저장 통로(개발 서버 전용)
  // gameLogDevPlugin: /game-log 게임 로그 자동 연결 통로(개발 서버 전용, 읽기 전용, scripts/vite-game-log-plugin.ts)
  plugins: [react(), wallsDevPlugin(), gameLogDevPlugin()],
  // /tt-api: TarkovTracker API 중계(개발 서버 전용, scripts/tt-proxy.ts)
  server: { proxy: ttProxy() },
  test: {
    globals: true,
  },
})
