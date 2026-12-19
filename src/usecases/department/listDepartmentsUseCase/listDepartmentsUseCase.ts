import { getRepository } from '@raymondfox/lite-orm';
import { Department } from '../../../entities';
import { ListDepartmentsUseCaseDTO } from './listDepartmentsUseCaseDTO';

export default class ListDepartmentsUseCase {
  async execute(dto: ListDepartmentsUseCaseDTO) {
    const filters: Record<string, unknown> = {};
    if (dto.isActive !== undefined) filters.isActive = dto.isActive;
    if (dto.isServiceable !== undefined) filters.isServiceable = dto.isServiceable;
    return getRepository(Department).find({ filters, sort: { name: 'asc' } });
  }
}
