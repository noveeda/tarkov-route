/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { wallsDevPlugin } from './scripts/vite-walls-plugin.ts'
import { groundWallsEndpoint, ROUTE_MAPS } from './src/maps/route-maps.ts'

// 지상 외벽·출입구 파일이 있는 맵(스트리트)마다 저장 통로를 하나씩 붙인다.
const groundWallsPlugins = Object.values(ROUTE_MAPS).flatMap((m) =>
  m.groundWalls ? [wallsDevPlugin(m.groundWalls.path, groundWallsEndpoint(m.id))] : [],
)

// https://vite.dev/config/
export default defineConfig({
  // wallsDevPlugin: ?edit=walls 벽·문 편집 도구의 저장 통로(개발 서버 전용)
  plugins: [react(), wallsDevPlugin(), ...groundWallsPlugins],
  test: {
    globals: true,
  },
})
