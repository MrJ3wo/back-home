import { defineConfig } from 'vite';

export default defineConfig({
  // Göreli yollar: yayın sürümü hangi adreste ya da alt klasörde açılırsa açılsın çalışır.
  base: './',
  build: {
    // Three.js tek pakette ~750 kB; bu boyut beklenen, uyarı eşiği buna göre.
    chunkSizeWarningLimit: 1000,
  },
});
