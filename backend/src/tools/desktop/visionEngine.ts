import { GoogleGenerativeAI } from '@google/generative-ai';
import { runUiaCommand, type ScreenCaptureResult } from './uiaEngine.ts';

export interface VisionClickResult {
  success: boolean;
  x?: number;
  y?: number;
  error?: string;
}

interface VisionCoordinateResponse {
  found?: boolean;
  x?: number;
  y?: number;
  reason?: string;
}

const DEFAULT_VISION_MODEL = 'gemini-2.5-flash';

function extractJsonObject(raw: string): VisionCoordinateResponse {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  return JSON.parse(cleaned) as VisionCoordinateResponse;
}

export async function visionClick(
  windowTitle: string,
  elementName: string,
  screenshotBuffer?: Buffer
): Promise<VisionClickResult> {
  const apiKey = (process.env.VISION_API_KEY || process.env.GOOGLE_API_KEY)?.trim();
  if (!apiKey) {
    return { success: false, error: 'Vision API not configured' };
  }

  let base64Image: string;
  let offsetX = 0;
  let offsetY = 0;
  let dimensionsHint = '';

  if (screenshotBuffer) {
    base64Image = screenshotBuffer.toString('base64');
  } else {
    const capture = await runUiaCommand<ScreenCaptureResult>(
      { action: 'captureWindow', windowTitle },
      8000
    );
    if (!capture.success || !capture.base64) {
      return {
        success: false,
        error: capture.error || 'Failed to capture window screenshot.',
      };
    }
    base64Image = capture.base64;
    offsetX = capture.left ?? 0;
    offsetY = capture.top ?? 0;
    if (capture.width && capture.height) {
      dimensionsHint = ` The screenshot is ${capture.width}x${capture.height} pixels.`;
    }
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({
      model: process.env.VISION_MODEL || DEFAULT_VISION_MODEL,
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
      },
    });

    const prompt =
      `Find the UI element "${elementName}" in this screenshot of window "${windowTitle}".${dimensionsHint} ` +
      'Return ONLY JSON with pixel coordinates relative to the top-left of this screenshot: ' +
      '{"found": true, "x": <integer>, "y": <integer>} or {"found": false, "reason": "..."}.';

    const response = await model.generateContent([
      prompt,
      {
        inlineData: {
          mimeType: 'image/png',
          data: base64Image,
        },
      },
    ]);

    const parsed = extractJsonObject(response.response.text());
    if (!parsed.found || typeof parsed.x !== 'number' || typeof parsed.y !== 'number') {
      return {
        success: false,
        error: parsed.reason || `Element "${elementName}" not found in screenshot.`,
      };
    }

    const screenX = Math.round(offsetX + parsed.x);
    const screenY = Math.round(offsetY + parsed.y);

    await runUiaCommand<{ success: boolean }>({
      action: 'mouseClick',
      x: screenX,
      y: screenY,
    });

    return { success: true, x: screenX, y: screenY };
  } catch (err) {
    return {
      success: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
