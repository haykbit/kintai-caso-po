import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import path, { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));
const localFiles = new Map([
  ['/datos/clientes.csv', ['datos/clientes.csv', 'text/csv; charset=utf-8']],
  ['/datos/configuracion_monitorizacion.csv', ['datos/configuracion_monitorizacion.csv', 'text/csv; charset=utf-8']],
  ['/datos/documentos.csv', ['datos/documentos.csv', 'text/csv; charset=utf-8']],
  ['/datos/LEEME.txt', ['datos/LEEME.txt', 'text/plain; charset=utf-8']],
  ['/estado_clientes.csv', ['estado_clientes.csv', 'text/csv; charset=utf-8']],
  ['/cola_cs.csv', ['cola_cs.csv', 'text/csv; charset=utf-8']],
  ['/seguimiento_legal.csv', ['seguimiento_legal.csv', 'text/csv; charset=utf-8']],
]);

function localDataPlugin() {
  const serveFiles = (_server, req, res, next) => {
    let pathname;
    try { pathname = new URL(req.url ?? '/', 'http://localhost').pathname; }
    catch { return next(); }
    const file = localFiles.get(pathname);
    if (!file) return next();
    try {
      res.statusCode = 200;
      res.setHeader('Content-Type', file[1]);
      res.setHeader('Cache-Control', 'no-store');
      res.end(readFileSync(resolve(projectRoot, file[0])));
    } catch {
      res.statusCode = 404;
      res.end('No se pudo leer el archivo local.');
    }
  };
  return {
    name: 'local-project-data',
    configureServer(server) { server.middlewares.use((req, res, next) => serveFiles(server, req, res, next)); },
    configurePreviewServer(server) { server.middlewares.use((req, res, next) => serveFiles(server, req, res, next)); },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localDataPlugin()],
  resolve: {
    alias: { '@': path.resolve(projectRoot, 'src') },
  },
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
  },
});
