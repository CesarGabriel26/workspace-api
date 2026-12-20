import { getRepository } from '@raymondfox/lite-orm';
import { User } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { sanitizeUser } from '../../../utils/user-serializer.util';
import { TogglePasswordResetDTO } from './togglePasswordResetUseCaseDTO';

export default class TogglePasswordResetUseCase {
  async execute(userId: string, dto: TogglePasswordResetDTO) {
    const userRepo = getRepository(User);
    const user = await userRepo.findById(userId);
    if (!user) {
      throw httpError(404, 'Usuário não encontrado.', 'USER_NOT_FOUND');
    }

    const [updated] = await userRepo.update({ id: userId }, { isReset: dto.isReset });
    return sanitizeUser(updated || user);
  }
}
