import { getRepository } from '@raymondfox/lite-orm';
import { Channel } from '../../../entities';
import { ListChannelsUseCaseDTO } from './listChannelsUseCaseDTO';

export default class ListChannelsUseCase {
  async execute(dto: ListChannelsUseCaseDTO) {
    const filters: Record<string, unknown> = {};
    if (dto.type) filters.type = dto.type;
    if (dto.isActive !== undefined) filters.isActive = dto.isActive;
    return getRepository(Channel).find({
      filters,
      sort: { name: 'asc' },
      fields: { $exclude: ['settings'] },
    });
  }
}
