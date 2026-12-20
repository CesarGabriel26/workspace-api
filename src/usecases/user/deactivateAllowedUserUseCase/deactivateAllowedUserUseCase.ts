import { getRepository } from '@raymondfox/lite-orm';
import { User, UserSession } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';

export default class DeactivateAllowedUserUseCase {
  async execute(userId: string) {
    const userRepo = getRepository(User);
    const user = await userRepo.findById(userId);
    if (!user) {
      throw httpError(404, 'Usuário não encontrado.', 'USER_NOT_FOUND');
    }

    await userRepo.update(
      { id: userId },
      { isActive: false, isEmailAllowed: false, isOnline: false, userStatus: 'offline' },
    );
    await getRepository(UserSession).update({ userId, revokedAt: null }, { revokedAt: new Date() });

    return { message: 'Usuário desativado com sucesso.' };
  }
}
