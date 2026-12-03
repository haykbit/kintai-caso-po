import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import path, { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendRoot = fileURLToPath(new URL('.', import.meta.url));
const repositoryRoot = resolve(frontendRoot, '..');
const pagesBase = process.env.GITHUB_PAGES === 'true' ? '/kintai-caso-po/' : '/';
const dataFiles = new Map([
  ['/datos/clientes.csv', ['datos/clientes.csv', 'datos/clientes.csv', 'text/csv; charset=utf-8']],
  ['/datos/configuracion_monitorizacion.csv', ['datos/configuracion_monitorizacion.csv', 'datos/configuracion_monitorizacion.csv', 'text/csv; charset=utf-8']],
  ['/datos/documentos.csv', ['datos/documentos.csv', 'datos/documentos.csv', 'text/csv; charset=utf-8']],
  ['/datos/LEEME.txt', ['datos/LEEME.txt', 'datos/LEEME.txt', 'text/plain; charset=utf-8']],
  ['/resultados/estado_clientes.csv', ['resultados/estado_clientes.csv', 'resultados/estado_clientes.csv', 'text/csv; charset=utf-8']],
  ['/resultados/lista_empresas_cs.csv', ['resultados/lista_empresas_cs.csv', 'resultados/lista_empresas_cs.csv', 'text/csv; charset=utf-8']],
  ['/resultados/seguimiento_legal.csv', ['resultados/seguimiento_legal.csv', 'resultados/seguimiento_legal.csv', 'text/csv; charset=utf-8']],
]);

function projectDataPlugin() {
  const serveFiles = (req, res, next) => {
    let pathname;
    try { pathname = new URL(req.url ?? '/', 'http://localhost').pathname; }
    catch { return next(); }
    const basePrefix = pagesBase === '/' ? '' : pagesBase.slice(0, -1);
    const dataPath = basePrefix && pathname.startsWith(`${basePrefix}/`) ? pathname.slice(basePrefix.length) : pathname;
    const file = dataFiles.get(dataPath);
    if (!file) return next();
    try {
      res.statusCode = 200;
      res.setHeader('Content-Type', file[2]);
      res.setHeader('Cache-Control', 'no-store');
      res.end(readFileSync(resolve(repositoryRoot, file[0])));
    } catch {
      res.statusCode = 404;
      res.end('No se pudo leer el archivo de datos.');
    }
  };

  return {
    name: 'project-data',
    configureServer(server) { server.middlewares.use((req, res, next) => serveFiles(req, res, next)); },
    configurePreviewServer(server) { server.middlewares.use((req, res, next) => serveFiles(req, res, next)); },
    generateBundle() {
      for (const [url, [filePath, outputPath]] of dataFiles) {
        this.emitFile({ type: 'asset', fileName: outputPath, source: readFileSync(resolve(repositoryRoot, filePath)) });
      }
    },
  };
}

export default defineConfig({
  root: frontendRoot,
  base: pagesBase,
  plugins: [react(), tailwindcss(), projectDataPlugin()],
  resolve: {
    alias: { '@': path.resolve(frontendRoot, 'src') },
  },
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
  },
});
