import { Router } from 'express';
import { chatWithAgent, resetAgentMemory, synthesizeTts, voiceWithAgent } from './agent.controller.ts';

const agentRouter = Router();

agentRouter.post('/chat', chatWithAgent);
agentRouter.post('/voice', voiceWithAgent);
agentRouter.post('/tts', synthesizeTts);
agentRouter.delete('/memory', resetAgentMemory);
agentRouter.delete('/memory/:sessionId', resetAgentMemory);

export default agentRouter;
