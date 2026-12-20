import { getDatabase } from '@raymondfox/lite-orm';
import { User } from '../../../entities';
import { CheckPasswordResetDTO } from './checkPasswordResetUseCaseDTO';

export default class CheckPasswordResetUseCase {
  async execute(dto: CheckPasswordResetDTO) {
    const email = dto.email.trim().toLowerCase();
    return getDatabase().transaction(async (_client, tx) => {
      const user = await tx.getRepository(User).findOne({ filters: { email, isActive: true } });
      return {
        canReset: Boolean(user && user.isReset),
      };
    });
  }
}
