import type { E2EConfig } from 'e2e'
import { web } from '@e2e-dev/web'

if (process.env.CI && process.env.CI !== 'false') throw new Error('Run the browser suite locally.')

export default {
  workers: 1,
  retries: 0,
  video: 'off',
  actionTimeout: 8000,
  targets: [{
    name: 'chromium',
    engine: web({ reducedMotion: 'reduce' }),
    app: {
      url: 'http://127.0.0.1:0/spider-solitaire/',
      command: {
        executable: 'node',
        args: ['../node_modules/vite/bin/vite.js', '..', '--host', '127.0.0.1', '--port', '{port}', '--strictPort'],
      },
    },
  }],
} satisfies E2EConfig
