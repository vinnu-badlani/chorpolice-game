import { defineConfig } from 'vitest/config'
export default defineConfig({ test: { include: ['tests/*.probe.ts'], disableConsoleIntercept: true, testTimeout: 300000 } })
