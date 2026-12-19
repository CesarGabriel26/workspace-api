import ManageMessageController from './manageMessageController';
import {
  sendMessageSchema,
  editMessageSchema,
  messageIdParamSchema,
  searchMessagesSchema,
} from './manageMessageUseCaseDTO';

export default new ManageMessageController();
export { sendMessageSchema, editMessageSchema, messageIdParamSchema, searchMessagesSchema };
