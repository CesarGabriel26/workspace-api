import { getDatabase } from '@raymondfox/lite-orm';
import { User, UserSession } from '../../../entities';
import { hashPassword } from '../../../utils/auth.utils';
import { httpError } from '../../../utils/http-error.util';
import { CheckPasswordResetDTO, ResetPasswordDTO } from './resetPasswordUseCaseDTO';

export default class ResetPasswordUseCase {
  async check(dto: CheckPasswordResetDTO) {
    const email = dto.email.trim().toLowerCase();
    return getDatabase().transaction(async (_client, tx) => {
      const user = await tx.getRepository(User).findOne({ filters: { email, isActive: true } });
      return {
        canReset: Boolean(user && user.isReset),
      };
    });
  }

  async execute(dto: ResetPasswordDTO) {
    const email = dto.email.trim().toLowerCase();
    return getDatabase().transaction(async (_client, tx) => {
      const userRepo = tx.getRepository(User);
      const sessionRepo = tx.getRepository(UserSession);

      const user = await userRepo.findOne({ filters: { email, isActive: true } });
      if (!user) {
        throw httpError(404, 'Usuário não encontrado.', 'USER_NOT_FOUND');
      }
      if (!user.isReset) {
        throw httpError(403, 'Redefinição de senha não autorizada para este usuário.', 'RESET_NOT_AUTHORIZED');
      }

      const passwordHash = await hashPassword(dto.newPassword);
      const now = new Date();
      await userRepo.update({ id: user.id }, { passwordHash, isReset: false });
      await sessionRepo.update({ userId: user.id, revokedAt: null }, { revokedAt: now });

      return { message: 'Senha redefinida com sucesso. Faça login novamente.' };
    });
  }
}
