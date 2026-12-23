import { NextFunction, Request, Response } from 'express';
import { getRepository } from '@raymondfox/lite-orm';
import { extractBearerToken } from '@sunnysoft/sdk/auth';
import { User, UserSession } from '../entities';
import { verifyToken } from '../utils/auth.utils';
import logger from '../logger';

const log = logger.scope('AuthMiddleware');
const SESSION_ACTIVITY_THROTTLE_MS = 2 * 60 * 1000;

export interface AuthenticatedRequest extends Request {
  auth?: {
    userId: string;
    username: string;
    department: string;
    role: string;
    sessionId: string;
    user: User;
  };
}

export async function authMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  const token = extractBearerToken(req.header('Authorization'));

  if (!token) {
    return res.status(401).json({
      message: 'Token de acesso necessário',
      code: 'NO_TOKEN',
      timestamp: new Date().toISOString(),
    });
  }

  try {
    const decoded = verifyToken(token);
    const userId = String(decoded.userId || decoded.sub || decoded.id || '');

    if (!userId) {
      return res.status(401).json({
        message: 'Token inválido',
        code: 'INVALID_TOKEN',
        timestamp: new Date().toISOString(),
      });
    }

    const sessionRepo = getRepository(UserSession);
    const userRepo = getRepository(User);

    const [session, user] = await Promise.all([
      sessionRepo.findOne({ filters: { token, userId, revokedAt: null } }),
      userRepo.findOne({ filters: { id: userId, isActive: true } }),
    ]);

    if (!user) {
      return res.status(401).json({
        message: 'Usuário não encontrado ou desativado',
        code: 'USER_NOT_FOUND',
        timestamp: new Date().toISOString(),
      });
    }

    if (!session) {
      return res.status(401).json({
        message: 'Token inválido ou sessão expirada. Faça login novamente.',
        code: 'TOKEN_MISMATCH',
        timestamp: new Date().toISOString(),
      });
    }

    // Atualiza atividade da sessão em background com throttle (evita 1 write por request HTTP)
    const lastActivityMs = session.lastActivity ? new Date(session.lastActivity).getTime() : 0;
    if (!lastActivityMs || Date.now() - lastActivityMs >= SESSION_ACTIVITY_THROTTLE_MS) {
      sessionRepo
        .update({ id: session.id }, { lastActivity: new Date() })
        .catch((err) => log.warn(`Falha ao atualizar lastActivity da sessão ${session.id}: ${err.message}`));
    }

    req.auth = {
      userId: user.id,
      username: user.username,
      department: user.department,
      role: user.role,
      sessionId: session.id,
      user,
    };

    return next();
  } catch (error: any) {
    if (error?.name === 'TokenExpiredError') {
      return res.status(401).json({
        message: 'Token expirado. Faça login novamente.',
        code: 'TOKEN_EXPIRED',
        timestamp: new Date().toISOString(),
      });
    }

    if (error?.name === 'JsonWebTokenError') {
      return res.status(401).json({
        message: 'Token inválido',
        code: 'INVALID_TOKEN',
        timestamp: new Date().toISOString(),
      });
    }

    log.error(`Erro inesperado na autenticação (${req.method} ${req.originalUrl}): ${error?.message || String(error)}`);
    return res.status(500).json({
      message: 'Erro interno do servidor',
      code: 'INTERNAL_ERROR',
      timestamp: new Date().toISOString(),
    });
  }
}

/**
 * Autenticação opcional: tenta resolver req.auth via Authorization Bearer ou query ?token=,
 * mas nunca bloqueia a requisição se o token estiver ausente ou inválido.
 */
export async function optionalAuthMiddleware(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction,
) {
  const headerToken = extractBearerToken(req.header('Authorization'));
  const queryToken = typeof req.query.token === 'string' ? req.query.token.trim() : null;
  const token = headerToken || queryToken;

  if (!token) {
    return next();
  }

  try {
    const decoded = verifyToken(token);
    const userId = String(decoded.userId || decoded.sub || decoded.id || '');
    if (!userId) return next();

    const sessionRepo = getRepository(UserSession);
    const userRepo = getRepository(User);

    const [session, user] = await Promise.all([
      sessionRepo.findOne({ filters: { token, userId, revokedAt: null } }),
      userRepo.findOne({ filters: { id: userId, isActive: true } }),
    ]);

    if (user && session) {
      req.auth = {
        userId: user.id,
        username: user.username,
        department: user.department,
        role: user.role,
        sessionId: session.id,
        user,
      };
    }
  } catch {
    // Token inválido ou expirado: segue como visitante
  }

  return next();
}

export function isKbEditorRole(role?: string | null): boolean {
  return Boolean((role || '').trim());
}

export function kbEditorMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
) {
  if (!req.auth) {
    return res.status(401).json({
      message: 'Token de acesso necessário',
      code: 'NO_TOKEN',
    });
  }
  return next();
}
