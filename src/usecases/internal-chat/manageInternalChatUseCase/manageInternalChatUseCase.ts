import { InternalChatActor } from '../internalChat.helpers';
import { CreateGroupDTO, EditInternalMessageDTO, SendInternalMessageDTO, StartDirectChatDTO, UpdateGroupDTO } from './manageInternalChatUseCaseDTO';
import ListInternalChatsUseCase from '../listInternalChatsUseCase/listInternalChatsUseCase';
import StartDirectChatUseCase from '../startDirectChatUseCase/startDirectChatUseCase';
import CreateInternalGroupUseCase from '../createInternalGroupUseCase/createInternalGroupUseCase';
import UpdateInternalGroupUseCase from '../updateInternalGroupUseCase/updateInternalGroupUseCase';
import ListInternalMessagesUseCase from '../listInternalMessagesUseCase/listInternalMessagesUseCase';
import SendInternalMessageUseCase from '../sendInternalMessageUseCase/sendInternalMessageUseCase';
import EditInternalMessageUseCase from '../editInternalMessageUseCase/editInternalMessageUseCase';
import DeleteInternalMessageUseCase from '../deleteInternalMessageUseCase/deleteInternalMessageUseCase';
import MarkInternalChatReadUseCase from '../markInternalChatReadUseCase/markInternalChatReadUseCase';
import GetInternalMessageMediaUseCase from '../getInternalMessageMediaUseCase/getInternalMessageMediaUseCase';

export { InternalChatActor };

export default class ManageInternalChatUseCase {
  listChats(actor: InternalChatActor) { return new ListInternalChatsUseCase().execute(actor); }
  startDirectChat(actor: InternalChatActor, dto: StartDirectChatDTO) { return new StartDirectChatUseCase().execute(actor, dto); }
  createGroup(actor: InternalChatActor, dto: CreateGroupDTO) { return new CreateInternalGroupUseCase().execute(actor, dto); }
  updateGroup(actor: InternalChatActor, chatId: string, dto: UpdateGroupDTO) { return new UpdateInternalGroupUseCase().execute(actor, chatId, dto); }
  listMessages(actor: InternalChatActor, chatId: string, limit: number, before?: string) {
    return new ListInternalMessagesUseCase().execute(actor, { chatId, limit, before });
  }
  sendMessage(actor: InternalChatActor, chatId: string, dto: SendInternalMessageDTO, file?: Express.Multer.File) {
    return new SendInternalMessageUseCase().execute(actor, chatId, dto, file);
  }
  editMessage(actor: InternalChatActor, messageId: string, dto: EditInternalMessageDTO) {
    return new EditInternalMessageUseCase().execute(actor, messageId, dto);
  }
  deleteMessage(actor: InternalChatActor, messageId: string) { return new DeleteInternalMessageUseCase().execute(actor, messageId); }
  markAsRead(actor: InternalChatActor, chatId: string) { return new MarkInternalChatReadUseCase().execute(actor, chatId); }
  getMedia(actor: InternalChatActor, messageId: string) { return new GetInternalMessageMediaUseCase().execute(actor, messageId); }
}
