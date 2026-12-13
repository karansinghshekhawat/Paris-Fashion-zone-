import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { createApiApp, syncAllLocalDbToSupabase } from './serverApp.ts';

async function startServer() {
  const app = createApiApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build assets not found.');
      }
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PARIS THE FASHION ZONE server listening on http://0.0.0.0:${PORT}`);
    setTimeout(() => {
      void syncAllLocalDbToSupabase().then((res) => {
        if (res.synced) {
          console.log(
            `Supabase sync complete: ${res.users} users, ${res.addresses} addresses, ${res.orders} orders.`,
          );
        }
      });
    }, 3000);
  });
}

startServer().catch((err) => {
  console.error('Server startup error:', err);
  process.exit(1);
});
