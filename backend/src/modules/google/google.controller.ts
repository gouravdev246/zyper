import { Request, Response } from 'express';
import {
  disconnectGoogleAccount,
  exchangeGoogleCode,
  getGoogleAuthUrl,
  getGoogleConnectionStatus,
} from './google.service.ts';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderCallbackPage(title: string, message: string, isError = false): string {
  const accent = isError ? '#ef4444' : '#14b8a6';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #f8fafc; display: grid; place-items: center; min-height: 100vh; margin: 0; }
    .card { background: #1e293b; border: 1px solid ${accent}55; border-radius: 16px; padding: 28px 32px; max-width: 440px; text-align: center; box-shadow: 0 20px 50px rgba(0,0,0,0.4); }
    h1 { margin: 0 0 10px; font-size: 20px; color: ${accent}; }
    p { margin: 0; font-size: 14px; line-height: 1.5; color: #cbd5e1; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(message)}</p>
  </div>
</body>
</html>`;
}

export async function getGoogleStatus(_req: Request, res: Response): Promise<void> {
  try {
    const status = await getGoogleConnectionStatus();
    res.status(200).json({ success: true, ...status });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to load Google status',
    });
  }
}

export function getGoogleConnectUrl(_req: Request, res: Response): void {
  try {
    const { url, redirectUri } = getGoogleAuthUrl();
    res.status(200).json({ success: true, url, redirectUri });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to generate Google OAuth URL',
    });
  }
}

export function redirectToGoogleConnect(_req: Request, res: Response): void {
  try {
    const { url } = getGoogleAuthUrl();
    res.redirect(url);
  } catch (error) {
    res
      .status(400)
      .send(
        renderCallbackPage(
          'Google OAuth Not Configured',
          error instanceof Error ? error.message : 'Missing Google OAuth credentials.',
          true
        )
      );
  }
}

export async function handleGoogleCallback(req: Request, res: Response): Promise<void> {
  const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
  if (oauthError) {
    res
      .status(400)
      .send(
        renderCallbackPage(
          'Google Connection Cancelled',
          `Google returned an error: ${oauthError}`,
          true
        )
      );
    return;
  }

  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : undefined;

  if (!code) {
    res
      .status(400)
      .send(renderCallbackPage('Missing Authorization Code', 'No code parameter received.', true));
    return;
  }

  try {
    const { email } = await exchangeGoogleCode(code, state);
    const label = email ? ` (${email})` : '';
    res
      .status(200)
      .send(
        renderCallbackPage(
          'Google Account Connected',
          `Connected${label} to Zyper for Gmail and Google Calendar. You can close this browser tab and return to Zyper.`
        )
      );
  } catch (error) {
    res
      .status(400)
      .send(
        renderCallbackPage(
          'Google Connection Failed',
          error instanceof Error ? error.message : 'Failed to complete OAuth flow.',
          true
        )
      );
  }
}

export async function disconnectGoogle(_req: Request, res: Response): Promise<void> {
  try {
    await disconnectGoogleAccount();
    res.status(200).json({
      success: true,
      connected: false,
      message: 'Google account disconnected.',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : 'Failed to disconnect Google account',
    });
  }
}
