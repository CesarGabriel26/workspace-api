import UpdateUserPreferencesController from './updateUserPreferencesController';
import {
  updateSignatureSchema,
  updateNotificationSettingsSchema,
  updateUserStatusSchema,
} from './updateUserPreferencesUseCaseDTO';

export default new UpdateUserPreferencesController();
export { updateSignatureSchema, updateNotificationSettingsSchema, updateUserStatusSchema };
