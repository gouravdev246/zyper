import { Request, Response } from 'express';
import { z } from 'zod';
import { clearAgentMemory, runAgent } from './agent.service.ts';

const chatSchema = z.object({
  message: z.string().trim().min(1, 'message is required'),
  sessionId: z.string().trim().min(1).optional().default('default'),
});

export async function chatWithAgent(req: Request, res: Response): Promise<void> {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: parsed.error.issues[0]?.message ?? 'Invalid request body',
    });
    return;
  }

  const { message, sessionId } = parsed.data;

  try {
    const reply = await runAgent(message, sessionId);
    res.status(200).json({
      success: true,
      sessionId,
      reply,
    });
  } catch (error) {
    console.error('[AgentController] chatWithAgent error:', error);
    res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Internal server error',
    });
  }
}

export async function resetAgentMemory(req: Request, res: Response): Promise<void> {
  const rawSessionId = req.params.sessionId ?? req.body?.sessionId;
  const sessionId =
    typeof rawSessionId === 'string' && rawSessionId.trim().length > 0
      ? rawSessionId.trim()
      : 'default';

  try {
    await clearAgentMemory(sessionId);
    res.status(200).json({
      success: true,
      sessionId,
      message: 'Agent memory cleared',
    });
  } catch (error) {
    console.error('[AgentController] resetAgentMemory error:', error);
    res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Internal server error',
    });
  }
}
