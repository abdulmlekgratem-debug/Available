import { fileURLToPath } from 'url';

export default {
  plugins: {
    // مسار الإعداد صريح حتى يعمل Tailwind مهما كان مجلد التشغيل
    tailwindcss: { config: fileURLToPath(new URL('./tailwind.config.js', import.meta.url)) },
    autoprefixer: {},
  },
};
