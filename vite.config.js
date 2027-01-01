import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';

// The browser itself refuses every network request, whatever the code tries to do.
const POLICY = [
  "default-src 'none'", "script-src 'unsafe-inline' 'wasm-unsafe-eval'", 'worker-src blob:', "style-src 'unsafe-inline'", 'img-src data: blob:',
  'font-src data: blob:', "connect-src 'none'", "form-action 'none'", "base-uri 'none'",
].join('; ');

const lockNetwork = {
  name: 'lock-network',
  apply: 'build',
  transformIndexHtml: html => html.replace('<head>', `<head>\n<meta http-equiv="Content-Security-Policy" content="${POLICY}">`),
};

// The text reader (worker, WebAssembly and English data) is packed into the page, because a page opened from disk cannot load files.
const packReader = {
  name: 'pack-reader',
  resolveId: id => (id === 'virtual:reader' ? '\0reader' : null),
  load(id) {
    if (id !== '\0reader') return null;
    const file = p => readFileSync(new URL(`./node_modules/${p}`, import.meta.url));
    const worker = gzipSync(Buffer.concat([file('tesseract.js-core/tesseract-core-simd-lstm.wasm.js'), Buffer.from(';\n'), file('tesseract.js/dist/worker.min.js')]), { level: 9 });
    const english = file('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz');
    return `export const worker = "${worker.toString('base64')}";\nexport const english = "${english.toString('base64')}";`;
  },
};

export default defineConfig({
  root: 'src',
  plugins: [packReader, lockNetwork, viteSingleFile()],
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' },
  test: { root: '.', include: ['tests/logic/**/*.test.js'] },
});
