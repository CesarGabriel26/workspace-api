import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import { env } from './config/env';
import routes from './routes';
import packagesRoutes from './routes/packages.routes';
import { errorHandlerMiddleware } from './middleware/error-handler.middleware';

export function createApp() {
  const app = express();

  app.set('trust proxy', true);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(
    cors({
      origin: env.corsOrigin === '*' ? true : env.corsOrigin.split(',').map((o) => o.trim()),
      credentials: true,
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '20mb' }));
  app.use(express.urlencoded({ extended: true, limit: '20mb' }));

  app.use('/api', routes);
  // Rota raiz compatível com os atualizadores do Chamados (/packages/latest e /packages/:old/:new)
  app.use('/packages', packagesRoutes);

  app.use((req, res) => {
    res.status(404).json({
      message: `Rota não encontrada: ${req.method} ${req.originalUrl}`,
      code: 'NOT_FOUND',
    });
  });

  app.use(errorHandlerMiddleware);

  return app;
}
