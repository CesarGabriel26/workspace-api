import { NextFunction, Request, Response } from 'express';
import logger from '../logger';

const log = logger.scope('HttpError');

export function errorHandlerMiddleware(
  err: any,
  req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (err instanceof SyntaxError && 'status' in err && err.status === 400 && 'body' in err) {
    log.warn(`JSON inválido em ${req.method} ${req.originalUrl}: ${err.message}`);
    return res.status(400).json({
      message: 'Payload JSON inválido',
      error: err.message,
    });
  }

  const status =
    typeof err?.status === 'number'
      ? err.status
      : typeof err?.statusCode === 'number'
        ? err.statusCode
        : 500;

  if (status >= 400 && status < 500) {
    log.warn(`Erro de cliente (${status}) em ${req.method} ${req.originalUrl}: ${err?.message || 'Requisição inválida'}`);
    return res.status(status).json({
      message: err?.message || 'Requisição inválida',
      code: err?.code,
      error: err?.message,
    });
  }

  log.error(`Erro interno em ${req.method} ${req.originalUrl}: ${err?.message || String(err)}`, {
    stack: err?.stack,
  });

  return res.status(500).json({
    message: 'Erro interno do servidor',
    error: process.env.NODE_ENV === 'production' ? undefined : err?.message,
  });
}
