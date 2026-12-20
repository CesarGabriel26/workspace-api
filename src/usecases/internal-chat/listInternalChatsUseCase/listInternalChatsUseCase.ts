import { ensureSectorGroups, InternalChatActor, queryHydratedInternalChats } from '../internalChat.helpers';

export default class ListInternalChatsUseCase {
  async execute(actor: InternalChatActor) {
    await ensureSectorGroups();
    return queryHydratedInternalChats(actor.userId);
  }
}
