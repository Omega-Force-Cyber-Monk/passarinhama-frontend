// Local browser QA only; uses the installed Vite and existing production config.
import { createServer } from 'vite';
const fixture = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Archicopro feature regression</title></head><body><div id="root"></div><script type="module" src="/tests/fixtures/features.jsx"></script></body></html>';
const server = await createServer({ server: { host: '127.0.0.1', port: 5179, strictPort: true }, plugins: [{ name: 'local-feature-qa', configureServer(server) {
  server.middlewares.use(async (req, res, next) => {
    if (req.headers.accept?.includes('text/html') && !req.url.startsWith('/@')) {
      res.setHeader('Content-Type', 'text/html'); res.end(await server.transformIndexHtml(req.url, fixture));
    } else next();
  });
} }] });
await server.listen(); server.printUrls();
