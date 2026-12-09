import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { componentTagger } from "lovable-tagger";
import { seoPrerender } from "./seo/prerender";

export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [
    react(),
    mode === 'development' && componentTagger(),
    seoPrerender(loadEnv(mode, __dirname, 'VITE_').VITE_SHEET_XLSX_URL || undefined),
  ].filter(Boolean),
  server: {
    host: '0.0.0.0',
    port: 8081,
    headers: {
      'Cache-Control': 'no-store',
    },
  },
  optimizeDeps: {
    include: [
      'leaflet',
      'leaflet.markercluster',
      'react-leaflet',
      'xlsx',
      'qrcode',
    ],
    exclude: ['lucide-react'],
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  assetsInclude: ['**/*.xlsx'],
  build: {
    // تحسين حجم الملفات
    target: 'es2020',
    cssMinify: true,
    rollupOptions: {
      output: {
        // فصل المكتبات الكبيرة لتحسين التخزين المؤقت
        manualChunks: {
          'xlsx': ['xlsx'],
          'leaflet': ['leaflet', 'react-leaflet'],
        }
      }
    }
  },
}));
