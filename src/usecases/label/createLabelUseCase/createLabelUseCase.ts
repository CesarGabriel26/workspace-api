import { getRepository } from '@raymondfox/lite-orm';
import { Label } from '../../../entities';
import { CreateLabelUseCaseDTO } from './createLabelUseCaseDTO';

export default class CreateLabelUseCase {
  async execute(dto: CreateLabelUseCaseDTO, username: string) {
    try {
      return await getRepository(Label).insert({
        name: dto.name,
        color: dto.color ?? '#3B82F6',
        createdBy: username,
      });
    } catch (error) {
      if ((error as { code?: string })?.code === '23505') {
        throw Object.assign(new Error('Já existe uma etiqueta com esse nome.'), { status: 409, code: 'LABEL_ALREADY_EXISTS' });
      }
      throw error;
    }
  }
}
