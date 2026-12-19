import { getRepository } from '@raymondfox/lite-orm';
import { User } from '../../../entities';

export default class ValidateAllowedEmailUseCase {
  async execute(email: string) {
    const normalized = email.trim().toLowerCase();
    const user = await getRepository(User).findOne({
      filters: { email: normalized, isEmailAllowed: true, isActive: true },
    });

    if (!user) {
      return { allowed: false, department: null, departmentId: null };
    }

    return {
      allowed: true,
      department: user.department,
      departmentId: user.departmentId ?? null,
    };
  }
}
