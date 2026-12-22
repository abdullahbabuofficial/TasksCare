import { defineConfig } from 'vite'
import path from 'path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'

const capacitorBuild =
  process.env.CAPACITOR_BUILD === '1' || process.env.CAPACITOR_BUILD === 'true'

export default defineConfig({
  // Capacitor WebView: relative base so chunks resolve from android_asset.
  // GitLab Pages: set VITE_BASE_PATH=/taskscare/ in CI (project URL path).
  base: capacitorBuild ? './' : process.env.VITE_BASE_PATH || '/',
  plugins: [
    // The React and Tailwind plugins are both required for Make, even if
    // Tailwind is not being actively used – do not remove them
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      // Alias @ to the src directory
      '@': path.resolve(__dirname, './src'),
    },
  },

  // File types to support raw imports. Never add .css, .tsx, or .ts files to this.
  assetsInclude: ['**/*.svg', '**/*.csv'],

  server: {
    // Allow local admin subdomain testing via admin.taskscare.local:5181
    host: '0.0.0.0',
    port: Number(process.env.VITE_DEV_PORT) || 5180,
    allowedHosts: ['localhost', '127.0.0.1', 'admin.taskscare.local'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('@supabase')) return 'vendor-supabase'
          if (id.includes('@radix-ui')) return 'vendor-radix'
          if (id.includes('recharts')) return 'vendor-charts'
          if (id.includes('motion')) return 'vendor-motion'
          if (
            id.includes('/clsx/') ||
            id.includes('/tailwind-merge/') ||
            id.includes('/class-variance-authority/')
          ) {
            return 'vendor-utils'
          }
          if (/[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) {
            return 'vendor-react'
          }
          return undefined
        },
      },
    },
  },
})
