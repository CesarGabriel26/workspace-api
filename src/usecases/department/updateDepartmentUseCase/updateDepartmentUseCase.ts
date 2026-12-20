import { getRepository } from '@raymondfox/lite-orm';
import { Department } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { UpdateDepartmentDTO } from './updateDepartmentUseCaseDTO';

export default class UpdateDepartmentUseCase {
  async execute(id: string, dto: UpdateDepartmentDTO): Promise<Department> {
    const repo = getRepository(Department);
    const current = await repo.findById(id);
    if (!current) {
      throw httpError(404, 'Departamento não encontrado.', 'DEPARTMENT_NOT_FOUND');
    }

    const patch: Partial<Department> = {};
    if (dto.name !== undefined) patch.name = dto.name.trim();
    if (dto.slug !== undefined) patch.slug = dto.slug.trim().toLowerCase();
    if (dto.color !== undefined) patch.color = dto.color.trim();
    if (dto.isServiceable !== undefined) patch.isServiceable = dto.isServiceable;
    if (dto.isActive !== undefined) patch.isActive = dto.isActive;

    if (patch.slug && patch.slug !== current.slug) {
      const clash = await repo.findOne({ filters: { slug: patch.slug } });
      if (clash && clash.id !== id) {
        throw httpError(409, 'Já existe um departamento com este slug.', 'DEPARTMENT_CONFLICT');
      }
    }

    if (patch.name && patch.name.toLowerCase() !== current.name.toLowerCase()) {
      const clash = await repo.findOne({ filters: { name: { $ilike: patch.name } } });
      if (clash && clash.id !== id) {
        throw httpError(409, 'Já existe um departamento com este nome.', 'DEPARTMENT_CONFLICT');
      }
    }

    const [updated] = await repo.update({ id }, patch);
    return updated || { ...current, ...patch };
  }
}
