import { defineConfig } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, relative } from 'node:path';

// Faqat dev rejimida: tools/convert.html brauzerda FBX → GLB qilib, natijani shu yerga yuboradi.
// Faqat public/models/ ichiga yozishga ruxsat beriladi.
const saveEndpoint = {
  name: 'qd-save-model',
  apply: 'serve',
  configureServer(server) {
    const root = resolve(server.config.root, 'public/models');
    server.middlewares.use('/__save', async (req, res) => {
      try {
        const file = new URL(req.url, 'http://x').searchParams.get('file') || '';
        const out = resolve(root, file);
        if (req.method !== 'POST' || relative(root, out).startsWith('..') || !/\.(glb|json)$/.test(out)) {
          res.statusCode = 400;
          return res.end('bad request');
        }
        const chunks = [];
        for await (const c of req) chunks.push(c);
        await mkdir(dirname(out), { recursive: true });
        await writeFile(out, Buffer.concat(chunks));
        res.end('ok');
      } catch (e) {
        res.statusCode = 500;
        res.end(String(e));
      }
    });
  },
};

export default defineConfig({
  plugins: [saveEndpoint],
  server: { host: 'localhost' },
  build: { target: 'es2022' }, // main.js top-level await ishlatadi
});
