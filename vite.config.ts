import tailwind from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
// Relative base: the same build runs at a domain root, in a sub-folder or inside an iframe.
export default defineConfig({ base: './', plugins: [react(), tailwind()], build: { target: 'es2022', chunkSizeWarningLimit: 1600 } })
