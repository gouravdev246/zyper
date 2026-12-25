import { Router } from 'express';
import {
  disconnectGoogle,
  getGoogleConnectUrl,
  getGoogleStatus,
  handleGoogleCallback,
  redirectToGoogleConnect,
} from './google.controller.ts';

const googleRouter = Router();

googleRouter.get('/status', getGoogleStatus);
googleRouter.get('/auth-url', getGoogleConnectUrl);
googleRouter.get('/connect', redirectToGoogleConnect);
googleRouter.get('/callback', handleGoogleCallback);
googleRouter.delete('/disconnect', disconnectGoogle);

export default googleRouter;
