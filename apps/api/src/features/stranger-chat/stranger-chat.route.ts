import { Hono } from 'hono';
import {
  requireAuth,
  requireActiveAccount,
  requireProfile,
} from '../../infra/middleware';
import { StrangerChatController } from './stranger-chat.controller';

const strangerChatRouter = new Hono();

strangerChatRouter.use('*', requireAuth, requireActiveAccount, requireProfile('patient'));

strangerChatRouter.get('/state', StrangerChatController.getState);
strangerChatRouter.post('/queue/join', StrangerChatController.joinQueue);
strangerChatRouter.post('/queue/leave', StrangerChatController.leaveQueue);

strangerChatRouter.post('/session/messages', StrangerChatController.sendMessage);
strangerChatRouter.post('/session/typing', StrangerChatController.setTyping);
strangerChatRouter.post('/session/credential/request', StrangerChatController.requestCredentialShare);
strangerChatRouter.post('/session/credential-consent', StrangerChatController.respondCredentialConsent);

strangerChatRouter.post('/session/audio/request', StrangerChatController.requestAudioCall);
strangerChatRouter.post('/session/audio/respond', StrangerChatController.respondAudioCall);
strangerChatRouter.post('/session/audio/token', StrangerChatController.getAudioToken);
strangerChatRouter.post('/session/audio/end', StrangerChatController.endAudioCall);

strangerChatRouter.post('/session/next', StrangerChatController.nextStranger);
strangerChatRouter.post('/session/end', StrangerChatController.endSession);
strangerChatRouter.post('/session/report', StrangerChatController.reportSession);

export { strangerChatRouter };
