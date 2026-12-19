import { getRepository } from '@raymondfox/lite-orm';
import { Department, User } from '../../../entities';
import { hashPassword } from '../../../utils/auth.utils';
import { httpError } from '../../../utils/http-error.util';
import { sanitizeUser } from '../../../utils/user-serializer.util';
import { RegisterUseCaseDTO } from './registerUseCaseDTO';

export default class RegisterUseCase {
  async execute(dto: RegisterUseCaseDTO) {
    const userRepo = getRepository(User);
    const deptRepo = getRepository(Department);

    const normalizedEmail = dto.email.trim().toLowerCase();
    const trimmedUsername = dto.username.trim();

    const preApproved = await userRepo.findOne({ filters: { email: normalizedEmail } });
    if (!preApproved || !preApproved.isEmailAllowed || !preApproved.isActive) {
      throw httpError(403, 'E-mail não autorizado para cadastro.', 'EMAIL_NOT_AUTHORIZED');
    }

    if (
      dto.department &&
      preApproved.department &&
      preApproved.department.toLowerCase() !== dto.department.trim().toLowerCase()
    ) {
      throw httpError(400, 'Departamento não corresponde ao pré-cadastro autorizado.', 'DEPARTMENT_MISMATCH');
    }

    const existingUsername = await userRepo.findOne({ filters: { username: trimmedUsername } });
    if (existingUsername && existingUsername.id !== preApproved.id) {
      throw httpError(409, 'Nome de usuário já está em uso.', 'USERNAME_TAKEN');
    }

    const passwordHash = await hashPassword(dto.password);
    const departmentRecord = preApproved.departmentId
      ? await deptRepo.findById(preApproved.departmentId)
      : await deptRepo.findOne({ filters: { name: preApproved.department } });

    const [updated] = await userRepo.update(
      { id: preApproved.id },
      {
        username: trimmedUsername,
        passwordHash,
        departmentId: departmentRecord?.id ?? preApproved.departmentId ?? null,
        department: departmentRecord?.name ?? preApproved.department,
        isReset: false,
      },
    );

    return {
      user: sanitizeUser(updated || preApproved),
    };
  }
}
