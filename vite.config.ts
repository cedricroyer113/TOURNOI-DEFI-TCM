import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';

// Version « sans dossiers » : tous les fichiers sont à la racine du dépôt.
// Ce petit module copie le manifeste et les icônes dans le site final.
const STATIC = ['sw.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
function staticFiles(): Plugin {
  return {
    name: 'tcm-static-files',
    enforce: 'post',
    generateBundle(_options, bundle) {
      for (const f of STATIC) this.emitFile({ type: 'asset', fileName: f, source: readFileSync(f) });
      for (const [source, target] of [['icon-192.png', 'tcm-logo-192.png'], ['icon-512.png', 'tcm-logo-512.png'], ['icon-maskable-512.png', 'tcm-logo-maskable-512.png']]) {
        this.emitFile({ type: 'asset', fileName: target, source: readFileSync(source) });
      }
      // Le manifeste doit rester à la racine du site (sinon ses liens vers les icônes ne marchent plus).
      for (const [name, file] of Object.entries(bundle)) {
        if (name.startsWith('assets/manifest-')) delete bundle[name];
        if (name === 'index.html' && file.type === 'asset') {
          file.source = String(file.source).replace(/\.\/assets\/manifest-[^"]+\.webmanifest/, './manifest.webmanifest');
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), staticFiles()],
  base: './',
  publicDir: false,
});
