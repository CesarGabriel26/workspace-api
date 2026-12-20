import { getRepository } from '@raymondfox/lite-orm';
import { User } from '../../../entities';
import { sanitizeUser } from '../../../utils/user-serializer.util';

export default class ListAllowedUsersUseCase {
  async execute() {
    const users = await getRepository(User).find({
      sort: { createdAt: 'desc' },
    });
    return users.map(sanitizeUser);
  }
}
