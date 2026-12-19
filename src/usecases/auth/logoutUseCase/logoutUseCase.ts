import { getRepository } from '@raymondfox/lite-orm';
import { UserSession } from '../../../entities';

export default class LogoutUseCase {
  async execute(sessionId: string) {
    await getRepository(UserSession).update({ id: sessionId }, { revokedAt: new Date() });
    return { message: 'Logout realizado com sucesso.' };
  }
}
