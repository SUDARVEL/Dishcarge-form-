import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The browser itself refuses every network request, whatever the code tries to do.
const POLICY = [
  "default-src 'none'", "script-src 'unsafe-inline'", "style-src 'unsafe-inline'", 'img-src data: blob:',
  'font-src data: blob:', "connect-src 'none'", "form-action 'none'", "base-uri 'none'",
].join('; ');

const lockNetwork = {
  name: 'lock-network',
  apply: 'build',
  transformIndexHtml: html => html.replace('<head>', `<head>\n<meta http-equiv="Content-Security-Policy" content="${POLICY}">`),
};

export default defineConfig({
  root: 'src',
  plugins: [lockNetwork, viteSingleFile()],
  build: { outDir: '../dist', emptyOutDir: true, target: 'es2022' },
  test: { root: '.', include: ['tests/logic/**/*.test.js'] },
});
