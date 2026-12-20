import { getRepository } from '@raymondfox/lite-orm';
import { User } from '../../../entities';
import { sanitizeUser } from '../../../utils/user-serializer.util';
import { UpdateSignatureDTO } from './updateSignatureUseCaseDTO';

export default class UpdateSignatureUseCase {
  async execute(userId: string, dto: UpdateSignatureDTO) {
    const [updated] = await getRepository(User).update(
      { id: userId },
      { signatureEnabled: dto.signatureEnabled },
    );
    return updated ? sanitizeUser(updated) : { id: userId, signatureEnabled: dto.signatureEnabled };
  }
}
