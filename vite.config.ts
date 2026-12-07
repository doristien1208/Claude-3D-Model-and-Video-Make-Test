import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/** 創作資料包（src/export/kit.ts）寫檔用：只在開發伺服器、只能寫進 docs/creative-kit/ */
function kitWriter(): Plugin {
  const root = resolve('docs/creative-kit');
  return {
    name: 'kit-writer',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__kit', (req, res) => {
        const path = new URL(req.url ?? '', 'http://localhost').searchParams.get('path') ?? '';
        const target = resolve(root, path);
        if (req.method !== 'POST' || !target.startsWith(root + sep)) {
          res.statusCode = 400;
          res.end('bad request');
          return;
        }
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          mkdirSync(dirname(target), { recursive: true });
          writeFileSync(target, Buffer.concat(chunks));
          res.end('ok');
        });
      });
    },
  };
}

// compare.html 與 tools/verify/ 只在開發伺服器上使用，正式建置只輸出 index.html
export default defineConfig({
  server: { port: 5173, strictPort: true },
  plugins: [kitWriter()],
});
