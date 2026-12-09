import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// relative asset paths: the app uses hash routes, so it works from any folder or GitHub Pages subpath
export default defineConfig({ base: './', plugins: [react()] })
