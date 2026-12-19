import crypto from 'crypto';
import { getRepository } from '@raymondfox/lite-orm';
import { Department, User, UserSession } from '../../../entities';
import { hashPassword } from '../../../utils/auth.utils';
import { httpError } from '../../../utils/http-error.util';
import { sanitizeUser } from '../../../utils/user-serializer.util';
import {
  CreateAllowedUserDTO,
  TogglePasswordResetDTO,
  UpdateAllowedUserDTO,
} from './manageAllowedUsersUseCaseDTO';

export default class ManageAllowedUsersUseCase {
  async list() {
    const users = await getRepository(User).find({
      sort: { createdAt: 'desc' },
    });
    return users.map(sanitizeUser);
  }

  async create(dto: CreateAllowedUserDTO, createdByUsername: string) {
    const userRepo = getRepository(User);
    const deptRepo = getRepository(Department);

    const department = await deptRepo.findById(dto.departmentId);
    if (!department || !department.isActive) {
      throw httpError(400, 'Departamento inválido ou inativo.', 'INVALID_DEPARTMENT');
    }

    const email = dto.email.trim().toLowerCase();
    const existingByEmail = await userRepo.findOne({ filters: { email } });
    if (existingByEmail) {
      throw httpError(409, 'Já existe um usuário com este e-mail.', 'EMAIL_ALREADY_EXISTS');
    }

    const baseUsername = dto.username?.trim() || email.split('@')[0];
    let candidateUsername = baseUsername;
    const existingUsername = await userRepo.findOne({ filters: { username: candidateUsername } });
    if (existingUsername) {
      candidateUsername = `${baseUsername}_${crypto.randomBytes(2).toString('hex')}`;
    }

    const tempPasswordHash = await hashPassword(crypto.randomBytes(16).toString('hex'));

    const created = await userRepo.insert({
      username: candidateUsername,
      email,
      passwordHash: tempPasswordHash,
      departmentId: department.id,
      department: department.name,
      role: dto.role || 'agent',
      signatureEnabled: false,
      whatsappEnabled: false,
      phoneNumber: '',
      notifyOnDuty: false,
      notifyOnBusinessHours: false,
      webPushNotifyOnDuty: true,
      webPushNotifyOnBusinessHours: true,
      notifyClientMessages: false,
      isOnline: false,
      userStatus: 'offline',
      lastSeen: new Date(),
      isReset: true,
      isActive: true,
      isEmailAllowed: true,
      createdBy: createdByUsername,
    });

    return sanitizeUser(created);
  }

  async update(userId: string, dto: UpdateAllowedUserDTO) {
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

  async deactivate(userId: string) {
    const userRepo = getRepository(User);
    const user = await userRepo.findById(userId);
    if (!user) {
      throw httpError(404, 'Usuário não encontrado.', 'USER_NOT_FOUND');
    }

    await userRepo.update({ id: userId }, { isActive: false, isEmailAllowed: false, isOnline: false, userStatus: 'offline' });
    await getRepository(UserSession).update({ userId, revokedAt: null }, { revokedAt: new Date() });

    return { message: 'Usuário desativado com sucesso.' };
  }

  async togglePasswordReset(userId: string, dto: TogglePasswordResetDTO) {
    const userRepo = getRepository(User);
    const user = await userRepo.findById(userId);
    if (!user) {
      throw httpError(404, 'Usuário não encontrado.', 'USER_NOT_FOUND');
    }

    const [updated] = await userRepo.update({ id: userId }, { isReset: dto.isReset });
    return sanitizeUser(updated || user);
  }
}
