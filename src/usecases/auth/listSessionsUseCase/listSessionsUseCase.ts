import { getRepository } from '@raymondfox/lite-orm';
import { UserSession } from '../../../entities';

export default class ListSessionsUseCase {
  async execute(userId: string, currentSessionId: string) {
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
}
