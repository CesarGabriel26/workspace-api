import { getRepository } from '@raymondfox/lite-orm';
import { Department } from '../../../entities';
import { httpError } from '../../../utils/http-error.util';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default class GetDepartmentUseCase {
  async execute(idOrSlug: string): Promise<Department> {
    const repo = getRepository(Department);
    const dept = UUID_REGEX.test(idOrSlug)
      ? await repo.findById(idOrSlug)
      : await repo.findOne({ filters: { slug: idOrSlug.toLowerCase() } });

    if (!dept) {
      throw httpError(404, 'Departamento não encontrado.', 'DEPARTMENT_NOT_FOUND');
    }
    return dept;
  }
}
