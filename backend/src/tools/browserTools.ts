import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright-core';
import { tool } from '@langchain/core/tools';
import { z } from 'zod';

const CDP_URL = process.env.CHROME_CDP_URL || 'http://127.0.0.1:9222';
const CHROME_USER_DATA_DIR =
  process.env.CHROME_USER_DATA_DIR ||
  path.join(process.env.LOCALAPPDATA || '', 'Google', 'Chrome', 'User Data');
const CHROME_PROFILE = process.env.CHROME_PROFILE || 'Default';
const DEVTOOLS_ACTIVE_PORT_PATH = path.join(CHROME_USER_DATA_DIR, 'DevToolsActivePort');

let browser: Browser | null = null;
let activeContext: BrowserContext | null = null;
let activePage: Page | null = null;

function getDevToolsWsUrl(): string | null {
  if (!existsSync(DEVTOOLS_ACTIVE_PORT_PATH)) return null;
  try {
    const lines = readFileSync(DEVTOOLS_ACTIVE_PORT_PATH, 'utf-8')
      .trim()
      .split(/\r?\n/);
    if (lines.length >= 2 && lines[0] && lines[1]) {
      return `ws://127.0.0.1:${lines[0].trim()}${lines[1].trim()}`;
    }
  } catch {
    return null;
  }
  return null;
}

function isChromeRunning(): Promise<boolean> {
  return new Promise((resolve) => {
    execFile('tasklist.exe', ['/FI', 'IMAGENAME eq chrome.exe', '/NH'], (err, stdout) => {
      if (err) return resolve(false);
      resolve(stdout.toLowerCase().includes('chrome.exe'));
    });
  });
}

async function connectExistingChrome(): Promise<BrowserContext | null> {
  // Chrome 136+ (chrome://inspect/#remote-debugging) writes a WebSocket path to DevToolsActivePort
  // and returns 404 on /json/version, so connect directly to the ws:// endpoint first.
  const wsUrl = getDevToolsWsUrl();
  if (wsUrl) {
    browser = await chromium.connectOverCDP(wsUrl, { timeout: 20000 });
    return browser.contexts()[0] ?? (await browser.newContext());
  }

  // Fallback for Chrome started with classic --remote-debugging-port=9222
  try {
    browser = await chromium.connectOverCDP(CDP_URL, { timeout: 2000 });
    return browser.contexts()[0] ?? (await browser.newContext());
  } catch {
    return null;
  }
}

async function getActivePage(): Promise<Page> {
  if (activePage && !activePage.isClosed()) {
    return activePage;
  }

  if (!activeContext) {
    activeContext = await connectExistingChrome();

    if (!activeContext) {
      if (await isChromeRunning()) {
        throw new Error(
          'Chrome is already running without remote debugging. Open chrome://inspect/#remote-debugging in Chrome, enable it (and click Allow when prompted), or close all Chrome windows first.'
        );
      }

      activeContext = await chromium.launchPersistentContext(CHROME_USER_DATA_DIR, {
        channel: 'chrome',
        headless: false,
        args: [`--profile-directory=${CHROME_PROFILE}`],
      });
    }

    activeContext.on('close', () => {
      activeContext = null;
      activePage = null;
      browser = null;
    });
  }

  const pages = activeContext.pages();
  activePage = pages[pages.length - 1] ?? (await activeContext.newPage());
  return activePage;
}

export async function closeBrowser(): Promise<void> {
  activePage = null;
  if (browser) {
    await browser.close().catch(() => {});
    browser = null;
    activeContext = null;
    return;
  }
  if (activeContext) {
    await activeContext.close().catch(() => {});
    activeContext = null;
  }
}

function normalizeUrl(url: string): string {
  const trimmed = url.trim();
  if (/^(https?:\/\/|file:\/\/|about:)/i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export async function browserNavigate(url: string) {
  const page = await getActivePage();
  const targetUrl = normalizeUrl(url);
  await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
  return {
    success: true,
    url: page.url(),
    title: await page.title(),
  };
}

export async function browserScroll(
  direction: 'up' | 'down' | 'top' | 'bottom',
  amount = 500
) {
  const page = await getActivePage();

  if (direction === 'top') {
    await page.evaluate(() => window.scrollTo(0, 0));
  } else if (direction === 'bottom') {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  } else {
    const deltaY = direction === 'up' ? -Math.abs(amount) : Math.abs(amount);
    await page.mouse.wheel(0, deltaY);
  }

  return { success: true, direction, amount };
}

export async function browserClick(target: string) {
  const page = await getActivePage();
  const isSelector = /^[#.[]/.test(target.trim());

  const locator = isSelector
    ? page.locator(target).first()
    : page
        .getByRole('button', { name: target })
        .or(page.getByRole('link', { name: target }))
        .or(page.getByText(target))
        .first();

  await locator.click({ timeout: 5000 });
  return { success: true, clicked: target, url: page.url() };
}

export async function browserType(target: string, text: string, pressEnter = false) {
  const page = await getActivePage();
  const isSelector = /^[#.[]|^input\b|^textarea\b/i.test(target.trim());

  const locator = isSelector
    ? page.locator(target).first()
    : page
        .getByPlaceholder(target)
        .or(page.getByLabel(target))
        .or(page.getByRole('textbox', { name: target }))
        .or(page.getByRole('searchbox', { name: target }))
        .first();

  await locator.fill(text, { timeout: 5000 });
  if (pressEnter) {
    await locator.press('Enter');
  }

  return { success: true, target, text, pressedEnter: pressEnter };
}

export async function browserGetPageSnapshot() {
  const page = await getActivePage();

  const elements = await page.evaluate(() => {
    const buttons: string[] = [];
    const links: Array<{ text: string; href: string }> = [];
    const inputs: string[] = [];

    const nodes = document.querySelectorAll(
      'button, [role="button"], input[type="submit"], input[type="button"], a[href], [role="link"], input:not([type="hidden"]), textarea, select, [role="textbox"], [role="searchbox"]'
    );

    for (const el of nodes) {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      if (
        rect.width <= 0 ||
        rect.height <= 0 ||
        style.visibility === 'hidden' ||
        style.display === 'none'
      ) {
        continue;
      }

      const tag = el.tagName.toLowerCase();
      const role = el.getAttribute('role');
      const input = el as HTMLInputElement;

      if (tag === 'a' || role === 'link') {
        if (links.length >= 40) continue;
        const text = (el.textContent || el.getAttribute('aria-label') || '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 80);
        if (text) {
          links.push({ text, href: (el as HTMLAnchorElement).getAttribute('href') ?? '' });
        }
      } else if (
        tag === 'button' ||
        role === 'button' ||
        (tag === 'input' && (input.type === 'submit' || input.type === 'button'))
      ) {
        if (buttons.length >= 40) continue;
        const label = (el.textContent || input.value || el.getAttribute('aria-label') || '')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 80);
        if (label) buttons.push(label);
      } else if (inputs.length < 30) {
        const label = (
          input.getAttribute('aria-label') ||
          input.placeholder ||
          input.name ||
          input.id ||
          input.type ||
          tag
        )
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 80);
        if (label) inputs.push(label);
      }
    }

    return { buttons, links, inputs };
  });

  return {
    success: true,
    url: page.url(),
    title: await page.title(),
    ...elements,
  };
}

export const browserNavigateTool = tool(
  async ({ url }) => JSON.stringify(await browserNavigate(url)),
  {
    name: 'browser_navigate',
    description: 'Opens a website URL in the active Chrome tab.',
    schema: z.object({
      url: z.string().describe('Website URL to open (e.g., "https://youtube.com" or "google.com").'),
    }),
  }
);

export const browserScrollTool = tool(
  async ({ direction, amount }) => JSON.stringify(await browserScroll(direction, amount ?? 500)),
  {
    name: 'browser_scroll',
    description: 'Scrolls the current web page up, down, to the top, or to the bottom.',
    schema: z.object({
      direction: z.enum(['up', 'down', 'top', 'bottom']).describe('Direction to scroll.'),
      amount: z
        .number()
        .optional()
        .describe('Pixels to scroll for "up" or "down" (defaults to 500).'),
    }),
  }
);

export const browserClickTool = tool(
  async ({ target }) => JSON.stringify(await browserClick(target)),
  {
    name: 'browser_click',
    description:
      'Clicks a button, link, or element on the current page by its visible text, ARIA role name, or CSS selector.',
    schema: z.object({
      target: z
        .string()
        .describe('Visible text, button/link label (e.g., "Subscribe", "Next", "Login"), or CSS selector.'),
    }),
  }
);

export const browserTypeTool = tool(
  async ({ target, text, pressEnter }) =>
    JSON.stringify(await browserType(target, text, pressEnter ?? false)),
  {
    name: 'browser_type',
    description:
      'Fills an input field or search bar identified by placeholder, label, or CSS selector, and optionally presses Enter.',
    schema: z.object({
      target: z
        .string()
        .describe('Input placeholder, ARIA label, or CSS selector (e.g., "Search", "Email").'),
      text: z.string().describe('Text to type into the input field.'),
      pressEnter: z
        .boolean()
        .optional()
        .describe('Whether to press Enter after filling the text (defaults to false).'),
    }),
  }
);

export const browserGetPageSnapshotTool = tool(
  async () => JSON.stringify(await browserGetPageSnapshot()),
  {
    name: 'browser_get_page_snapshot',
    description:
      'Reads the current page URL, title, and visible buttons, links, and inputs so you know what is on screen to interact with next.',
    schema: z.object({}),
  }
);

export const browserTools = [
  browserNavigateTool,
  browserScrollTool,
  browserClickTool,
  browserTypeTool,
  browserGetPageSnapshotTool,
];
