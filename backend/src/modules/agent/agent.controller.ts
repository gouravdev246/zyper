import { Request, Response } from 'express';
import { z } from 'zod';
import {
  clearAgentMemory,
  detectFollowUpExpected,
  isVoiceStopPhrase,
  runAgent,
  synthesizeSpeechBuffer,
  transcribeAudioBuffer,
} from './agent.service.ts';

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
      shouldListenFollowUp: detectFollowUpExpected(reply),
    });
  } catch (error) {
    console.error('[AgentController] chatWithAgent error:', error);
    res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Internal server error',
    });
  }
}

const voiceSchema = z.object({
  audioBase64: z.string().trim().min(1, 'audioBase64 is required'),
  mimeType: z.string().trim().min(1).optional().default('audio/wav'),
  sessionId: z.string().trim().min(1).optional().default('default'),
  includeAudio: z.boolean().optional().default(true),
  voice: z.string().trim().optional(),
});

async function trySynthesizeBase64(text: string, voice?: string): Promise<string | null> {
  try {
    const buf = await synthesizeSpeechBuffer(text, voice);
    return buf.length > 0 ? buf.toString('base64') : null;
  } catch (err) {
    console.warn('[AgentController] Edge TTS unavailable, falling back to browser TTS:', err);
    return null;
  }
}

export async function voiceWithAgent(req: Request, res: Response): Promise<void> {
  const parsed = voiceSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: parsed.error.issues[0]?.message ?? 'Invalid voice payload',
    });
    return;
  }

  const { audioBase64, mimeType, sessionId, includeAudio, voice } = parsed.data;

  try {
    const cleanBase64 = audioBase64.includes(',') ? audioBase64.split(',')[1] : audioBase64;
    const audioBuffer = Buffer.from(cleanBase64, 'base64');
    if (audioBuffer.length < 100) {
      res.status(400).json({
        success: false,
        message: 'Recorded audio is empty',
      });
      return;
    }

    const transcript = await transcribeAudioBuffer(audioBuffer, mimeType);
    if (!transcript) {
      res.status(200).json({
        success: true,
        sessionId,
        transcript: '',
        reply: '',
        shouldListenFollowUp: false,
      });
      return;
    }

    if (isVoiceStopPhrase(transcript)) {
      const reply = "Okay, I'll pause here. Say Hyy Zypee whenever you need me.";
      const replyAudio = includeAudio ? await trySynthesizeBase64(reply, voice) : null;
      res.status(200).json({
        success: true,
        sessionId,
        transcript,
        reply,
        shouldListenFollowUp: false,
        endedConversation: true,
        audioBase64: replyAudio,
        audioMimeType: replyAudio ? 'audio/mpeg' : undefined,
      });
      return;
    }

    const reply = await runAgent(transcript, sessionId);
    const shouldListenFollowUp = detectFollowUpExpected(reply);
    const replyAudio = includeAudio ? await trySynthesizeBase64(reply, voice) : null;

    res.status(200).json({
      success: true,
      sessionId,
      transcript,
      reply,
      shouldListenFollowUp,
      endedConversation: false,
      audioBase64: replyAudio,
      audioMimeType: replyAudio ? 'audio/mpeg' : undefined,
    });
  } catch (error) {
    console.error('[AgentController] voiceWithAgent error:', error);
    res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Internal server error',
    });
  }
}

const ttsSchema = z.object({
  text: z.string().trim().min(1, 'text is required'),
  voice: z.string().trim().optional(),
});

export async function synthesizeTts(req: Request, res: Response): Promise<void> {
  const parsed = ttsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      message: parsed.error.issues[0]?.message ?? 'Invalid TTS payload',
    });
    return;
  }

  try {
    const audioBuffer = await synthesizeSpeechBuffer(parsed.data.text, parsed.data.voice);
    res.status(200).json({
      success: true,
      audioBase64: audioBuffer.length > 0 ? audioBuffer.toString('base64') : null,
      audioMimeType: 'audio/mpeg',
    });
  } catch (error) {
    console.warn('[AgentController] synthesizeTts failed:', error);
    res.status(200).json({
      success: false,
      audioBase64: null,
      message: error instanceof Error ? error.message : 'TTS unavailable',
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
