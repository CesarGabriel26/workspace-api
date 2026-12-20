import { getRepository } from '@raymondfox/lite-orm';
import { UserSession } from '../../../entities';

export default class RevokeOtherSessionsUseCase {
  async execute(userId: string, currentSessionId: string) {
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
