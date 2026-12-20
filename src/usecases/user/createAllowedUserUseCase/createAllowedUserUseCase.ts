import crypto from 'crypto';
import { getRepository } from '@raymondfox/lite-orm';
import { Department, User } from '../../../entities';
import { hashPassword } from '../../../utils/auth.utils';
import { httpError } from '../../../utils/http-error.util';
import { sanitizeUser } from '../../../utils/user-serializer.util';
import { CreateAllowedUserDTO } from './createAllowedUserUseCaseDTO';

export default class CreateAllowedUserUseCase {
  async execute(dto: CreateAllowedUserDTO, createdByUsername: string) {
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
}
