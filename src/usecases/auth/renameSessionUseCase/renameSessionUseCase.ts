import { getRepository } from '@raymondfox/lite-orm';
import { UserSession } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';

export default class RenameSessionUseCase {
  async execute(userId: string, sessionId: string, sessionName: string) {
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
}
