import ManageChannelController from './manageChannelController';
import {
  channelIdParamSchema,
  createChannelSchema,
  updateChannelSchema,
} from './manageChannelUseCaseDTO';

export default new ManageChannelController();
export { channelIdParamSchema, createChannelSchema, updateChannelSchema };
