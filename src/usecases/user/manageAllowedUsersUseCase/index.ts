import ManageAllowedUsersController from './manageAllowedUsersController';
import {
  createAllowedUserSchema,
  updateAllowedUserSchema,
  userIdParamSchema,
  togglePasswordResetSchema,
} from './manageAllowedUsersUseCaseDTO';

export default new ManageAllowedUsersController();
export {
  createAllowedUserSchema,
  updateAllowedUserSchema,
  userIdParamSchema,
  togglePasswordResetSchema,
};
