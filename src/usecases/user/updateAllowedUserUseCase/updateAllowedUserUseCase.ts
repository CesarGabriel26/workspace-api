import { getRepository } from '@raymondfox/lite-orm';
import { Department, User, UserSession } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { sanitizeUser } from '../../../utils/user-serializer.util';
import { UpdateAllowedUserDTO } from './updateAllowedUserUseCaseDTO';

export default class UpdateAllowedUserUseCase {
  async execute(userId: string, dto: UpdateAllowedUserDTO) {
    const userRepo = getRepository(User);
    const user = await userRepo.findById(userId);
    if (!user) {
      throw httpError(404, 'Usuário não encontrado.', 'USER_NOT_FOUND');
    }

    const patch: Partial<User> = {};
    if (dto.email !== undefined) {
      const normalized = dto.email.trim().toLowerCase();
      const conflict = await userRepo.findOne({ filters: { email: normalized } });
      if (conflict && conflict.id !== userId) {
        throw httpError(409, 'E-mail já utilizado por outro usuário.', 'EMAIL_ALREADY_EXISTS');
      }
      patch.email = normalized;
    }

    if (dto.username !== undefined) {
      const trimmed = dto.username.trim();
      const conflict = await userRepo.findOne({ filters: { username: trimmed } });
      if (conflict && conflict.id !== userId) {
        throw httpError(409, 'Nome de usuário já está em uso.', 'USERNAME_TAKEN');
      }
      patch.username = trimmed;
    }

    if (dto.departmentId !== undefined) {
      const dept = await getRepository(Department).findById(dto.departmentId);
      if (!dept || !dept.isActive) {
        throw httpError(400, 'Departamento inválido ou inativo.', 'INVALID_DEPARTMENT');
      }
      patch.departmentId = dept.id;
      patch.department = dept.name;
    }

    if (dto.role !== undefined) patch.role = dto.role;
    if (dto.isActive !== undefined) patch.isActive = dto.isActive;
    if (dto.isEmailAllowed !== undefined) patch.isEmailAllowed = dto.isEmailAllowed;

    const [updated] = await userRepo.update({ id: userId }, patch);

    if (dto.isActive === false || dto.isEmailAllowed === false) {
      await getRepository(UserSession).update(
        { userId, revokedAt: null },
        { revokedAt: new Date() },
      );
    }

    return sanitizeUser(updated || user);
  }
}
