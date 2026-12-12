// Local QA: real page components, test-only transport, no live API access.
import { createServer } from 'vite';
const html = '<!doctype html><html><head><meta charset="utf-8"><title>Edit Member Local Regression</title></head><body><div id="root"></div><script type="module" src="/tests/fixtures/edit-member.jsx"></script></body></html>';
const server = await createServer({ server: { host: '127.0.0.1', port: 5180, strictPort: true }, plugins: [{ name: 'edit-member-fixture', configureServer(server) {
  server.middlewares.use(async (req, res, next) => {
    if (['/directory', '/admin', '/'].includes(req.url?.split('?')[0]) && req.headers.accept?.includes('text/html')) {
      res.setHeader('Content-Type', 'text/html'); res.end(await server.transformIndexHtml(req.url, html));
    } else next();
  });
} }] });
await server.listen(); server.printUrls();
