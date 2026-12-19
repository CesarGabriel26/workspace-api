import ManageClientController from './manageClientController';
import {
  clientIdParamSchema,
  createClientSchema,
  updateClientSchema,
  mergeClientsSchema,
} from './manageClientUseCaseDTO';

export default new ManageClientController();
export { clientIdParamSchema, createClientSchema, updateClientSchema, mergeClientsSchema };
