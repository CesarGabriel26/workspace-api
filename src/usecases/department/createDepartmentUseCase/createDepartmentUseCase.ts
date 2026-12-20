import { getRepository } from '@raymondfox/lite-orm';
import { Department } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';
import { CreateDepartmentDTO } from './createDepartmentUseCaseDTO';

function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

export default class CreateDepartmentUseCase {
  async execute(dto: CreateDepartmentDTO): Promise<Department> {
    const repo = getRepository(Department);
    const name = dto.name.trim();
    const slug = dto.slug?.trim().toLowerCase() || slugify(name);

    if (!slug) {
      throw httpError(400, 'Não foi possível gerar um slug válido para o departamento.', 'INVALID_SLUG');
    }

    const existing = await repo.findOne({
      filters: {
        $or: [{ slug }, { name: { $ilike: name } }],
      },
    });
    if (existing) {
      throw httpError(409, 'Já existe um departamento com este nome ou slug.', 'DEPARTMENT_CONFLICT');
    }

    return repo.insert({
      name,
      slug,
      color: dto.color?.trim() || '#64748b',
      isServiceable: dto.isServiceable ?? true,
      isActive: dto.isActive ?? true,
    });
  }
}
