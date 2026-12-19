import { getRepository } from '@raymondfox/lite-orm';
import { UserSession } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';

export default class ManageSessionsUseCase {
  async list(userId: string, currentSessionId: string) {
    const sessions = await getRepository(UserSession).find({
      filters: { userId, revokedAt: null },
      sort: { lastActivity: 'desc' },
    });

    return sessions.map((session) => ({
      id: session.id,
      deviceInfo: session.deviceInfo,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
      sessionName: session.sessionName,
      loginTime: session.loginTime,
      lastActivity: session.lastActivity,
      isCurrent: session.id === currentSessionId,
    }));
  }

  async rename(userId: string, sessionId: string, sessionName: string) {
    const repo = getRepository(UserSession);
    const session = await repo.findOne({ filters: { id: sessionId, userId, revokedAt: null } });
    if (!session) {
      throw httpError(404, 'Sessão não encontrada.', 'SESSION_NOT_FOUND');
    }

    const [updated] = await repo.update({ id: sessionId }, { sessionName: sessionName.trim() });
    return {
      id: updated?.id ?? session.id,
      sessionName: updated?.sessionName ?? sessionName.trim(),
    };
  }

  async revoke(userId: string, sessionId: string) {
    const repo = getRepository(UserSession);
    const session = await repo.findOne({ filters: { id: sessionId, userId, revokedAt: null } });
    if (!session) {
      throw httpError(404, 'Sessão não encontrada.', 'SESSION_NOT_FOUND');
    }

    await repo.update({ id: sessionId }, { revokedAt: new Date() });
    return { message: 'Sessão encerrada com sucesso.' };
  }

  async revokeOthers(userId: string, currentSessionId: string) {
    const repo = getRepository(UserSession);
    const sessions = await repo.find({ filters: { userId, revokedAt: null } });
    const now = new Date();
    let revokedCount = 0;

    for (const session of sessions) {
      if (session.id === currentSessionId) continue;
      await repo.update({ id: session.id }, { revokedAt: now });
      revokedCount += 1;
    }

    return { message: 'Outras sessões encerradas com sucesso.', revokedCount };
  }
}
