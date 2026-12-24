import { Router } from 'express';
import {
  deleteWorkspace,
  getConfig,
  getInstallAps,
  launchWorkspace,
  listWorkspaces,
  saveWorkspace,
  updateConfig,
} from './service.controller.ts';

const serviceRouter = Router();

serviceRouter.get('/getinsallapps', getInstallAps);
serviceRouter.get('/workspaces', listWorkspaces);
serviceRouter.post('/workspaces', saveWorkspace);
serviceRouter.delete('/workspaces/:key', deleteWorkspace);
serviceRouter.post('/workspaces/:key/open', launchWorkspace);
serviceRouter.get('/config', getConfig);
serviceRouter.put('/config', updateConfig);

export default serviceRouter;
