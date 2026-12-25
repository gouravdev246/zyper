import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { randomUUID } from 'node:crypto';

export interface UiaActionResult {
  success: boolean;
  error?: string;
}

export interface ScreenCaptureResult {
  success: boolean;
  base64?: string;
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  error?: string;
}

interface WorkerResponse {
  id: string;
  ok: boolean;
  result?: unknown;
  error?: string;
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
  timer: NodeJS.Timeout;
}

const DEFAULT_TIMEOUT_MS = 5000;

const POWERSHELL_BOOTSTRAP = `
$ErrorActionPreference = 'Stop'
[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

public static class ZyperWin32 {
  [StructLayout(LayoutKind.Sequential)]
  public struct RECT {
    public int Left;
    public int Top;
    public int Right;
    public int Bottom;
  }

  [DllImport("user32.dll")]
  public static extern bool SetForegroundWindow(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);

  [DllImport("user32.dll")]
  public static extern bool IsIconic(IntPtr hWnd);

  [DllImport("user32.dll")]
  public static extern bool GetWindowRect(IntPtr hWnd, out RECT lpRect);

  [DllImport("user32.dll")]
  public static extern bool SetCursorPos(int X, int Y);

  [DllImport("user32.dll")]
  public static extern void mouse_event(uint dwFlags, uint dx, uint dy, uint dwData, UIntPtr dwExtraInfo);

  public const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
  public const uint MOUSEEVENTF_LEFTUP = 0x0004;
}
"@ | Out-Null

$wshell = New-Object -ComObject WScript.Shell

function Find-TargetWindow([string]$titleQuery) {
  $q = $titleQuery.Trim().ToLowerInvariant()
  $procs = Get-Process | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero -and -not [string]::IsNullOrWhiteSpace($_.MainWindowTitle) }
  foreach ($p in $procs) {
    if ($p.MainWindowTitle.ToLowerInvariant().Contains($q)) {
      return [pscustomobject]@{
        Handle = $p.MainWindowHandle
        Title = $p.MainWindowTitle
        Element = [System.Windows.Automation.AutomationElement]::FromHandle($p.MainWindowHandle)
      }
    }
  }
  $children = [System.Windows.Automation.AutomationElement]::RootElement.FindAll(
    [System.Windows.Automation.TreeScope]::Children,
    [System.Windows.Automation.Condition]::TrueCondition
  )
  foreach ($el in $children) {
    $name = $el.Current.Name
    if (-not [string]::IsNullOrWhiteSpace($name) -and $name.ToLowerInvariant().Contains($q)) {
      return [pscustomobject]@{
        Handle = [IntPtr]$el.Current.NativeWindowHandle
        Title = $name
        Element = $el
      }
    }
  }
  return $null
}

function Focus-TargetWindow([string]$titleQuery) {
  $win = Find-TargetWindow $titleQuery
  if ($null -eq $win) { return $false }
  if ($win.Handle -ne [IntPtr]::Zero) {
    if ([ZyperWin32]::IsIconic($win.Handle)) {
      [ZyperWin32]::ShowWindow($win.Handle, 9) | Out-Null
    }
    if ([ZyperWin32]::SetForegroundWindow($win.Handle)) { return $true }
  }
  try {
    return [bool]$wshell.AppActivate($win.Title)
  } catch {
    return $false
  }
}

function Find-DescendantByName($root, [string]$nameQuery) {
  $q = $nameQuery.Trim().ToLowerInvariant()
  $all = $root.FindAll(
    [System.Windows.Automation.TreeScope]::Descendants,
    [System.Windows.Automation.Condition]::TrueCondition
  )
  foreach ($el in $all) {
    $n = $el.Current.Name
    if (-not [string]::IsNullOrWhiteSpace($n) -and $n.ToLowerInvariant().Contains($q)) {
      return $el
    }
  }
  return $null
}

function Invoke-Zyper([string]$b64) {
  $reqId = ''
  try {
    $line = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($b64))
    $req = $line | ConvertFrom-Json
    $reqId = [string]$req.id
    $res = $null

    switch ([string]$req.action) {
      'focusWindow' {
        $res = Focus-TargetWindow ([string]$req.windowTitle)
      }
      'uiaClick' {
        $win = Find-TargetWindow ([string]$req.windowTitle)
        if ($null -eq $win) {
          $res = @{ success = $false; error = "Window '$($req.windowTitle)' not found." }
          break
        }
        $el = Find-DescendantByName $win.Element ([string]$req.elementName)
        if ($null -eq $el) {
          $res = @{ success = $false; error = "Element '$($req.elementName)' not found in '$($req.windowTitle)'." }
          break
        }
        $invokeObj = $null
        if ($el.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$invokeObj)) {
          $invokeObj.Invoke()
          $res = @{ success = $true }
        } else {
          $res = @{ success = $false; error = "Element '$($req.elementName)' does not support InvokePattern." }
        }
      }
      'uiaSetText' {
        $win = Find-TargetWindow ([string]$req.windowTitle)
        if ($null -eq $win) {
          $res = @{ success = $false; error = "Window '$($req.windowTitle)' not found." }
          break
        }
        $el = Find-DescendantByName $win.Element ([string]$req.inputName)
        if ($null -eq $el) {
          $res = @{ success = $false; error = "Input '$($req.inputName)' not found in '$($req.windowTitle)'." }
          break
        }
        $valueObj = $null
        if ($el.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$valueObj)) {
          if ($valueObj.Current.IsReadOnly) {
            $res = @{ success = $false; error = "Input '$($req.inputName)' is read-only." }
          } else {
            $valueObj.SetValue([string]$req.text)
            $res = @{ success = $true }
          }
        } else {
          $res = @{ success = $false; error = "Input '$($req.inputName)' does not support ValuePattern." }
        }
      }
      'sendKeys' {
        [System.Windows.Forms.SendKeys]::SendWait([string]$req.keys)
        $res = @{ success = $true }
      }
      'captureWindow' {
        $left = 0; $top = 0; $width = 0; $height = 0
        $win = if ([string]::IsNullOrWhiteSpace([string]$req.windowTitle)) { $null } else { Find-TargetWindow ([string]$req.windowTitle) }
        $rect = New-Object ZyperWin32+RECT
        if ($null -ne $win -and $win.Handle -ne [IntPtr]::Zero -and [ZyperWin32]::GetWindowRect($win.Handle, [ref]$rect)) {
          $left = $rect.Left
          $top = $rect.Top
          $width = [Math]::Max(1, $rect.Right - $rect.Left)
          $height = [Math]::Max(1, $rect.Bottom - $rect.Top)
        } else {
          $bounds = [System.Windows.Forms.SystemInformation]::VirtualScreen
          $left = $bounds.Left
          $top = $bounds.Top
          $width = $bounds.Width
          $height = $bounds.Height
        }
        $bmp = New-Object System.Drawing.Bitmap($width, $height)
        $gfx = [System.Drawing.Graphics]::FromImage($bmp)
        $gfx.CopyFromScreen($left, $top, 0, 0, $bmp.Size)
        $ms = New-Object System.IO.MemoryStream
        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
        $b64Img = [Convert]::ToBase64String($ms.ToArray())
        $ms.Dispose()
        $gfx.Dispose()
        $bmp.Dispose()
        $res = @{ success = $true; base64 = $b64Img; left = $left; top = $top; width = $width; height = $height }
      }
      'mouseClick' {
        $x = [int]$req.x
        $y = [int]$req.y
        [ZyperWin32]::SetCursorPos($x, $y) | Out-Null
        Start-Sleep -Milliseconds 30
        [ZyperWin32]::mouse_event([ZyperWin32]::MOUSEEVENTF_LEFTDOWN, 0, 0, 0, [UIntPtr]::Zero)
        [ZyperWin32]::mouse_event([ZyperWin32]::MOUSEEVENTF_LEFTUP, 0, 0, 0, [UIntPtr]::Zero)
        $res = @{ success = $true }
      }
      default {
        throw "Unknown action: $($req.action)"
      }
    }

    $out = @{ id = $reqId; ok = $true; result = $res } | ConvertTo-Json -Compress -Depth 6
    [Console]::Out.WriteLine($out)
    [Console]::Out.Flush()
  } catch {
    $errOut = @{ id = $reqId; ok = $false; error = $_.Exception.Message } | ConvertTo-Json -Compress
    [Console]::Out.WriteLine($errOut)
    [Console]::Out.Flush()
  }
}
`;

let worker: ChildProcessWithoutNullStreams | null = null;
let stdoutBuffer = '';
const pending = new Map<string, PendingRequest>();

function rejectAllPending(reason: string): void {
  for (const [id, entry] of pending) {
    clearTimeout(entry.timer);
    entry.reject(new Error(reason));
    pending.delete(id);
  }
}

function handleStdoutData(chunk: Buffer): void {
  stdoutBuffer += chunk.toString('utf-8');

  let newlineIdx = stdoutBuffer.indexOf('\n');
  while (newlineIdx !== -1) {
    const line = stdoutBuffer.slice(0, newlineIdx).trim();
    stdoutBuffer = stdoutBuffer.slice(newlineIdx + 1);

    if (line.length > 0) {
      try {
        const msg = JSON.parse(line) as WorkerResponse;
        const req = pending.get(msg.id);
        if (req) {
          clearTimeout(req.timer);
          pending.delete(msg.id);
          if (msg.ok) {
            req.resolve(msg.result);
          } else {
            req.reject(new Error(msg.error || 'PowerShell UIA worker error'));
          }
        }
      } catch {
        // Ignore unexpected non-JSON lines from PowerShell startup/warnings
      }
    }

    newlineIdx = stdoutBuffer.indexOf('\n');
  }
}

function startWorker(): ChildProcessWithoutNullStreams {
  if (process.platform !== 'win32') {
    throw new Error('Windows UIA PowerShell worker is only supported on win32.');
  }

  if (worker && !worker.killed && worker.exitCode === null) {
    return worker;
  }

  const child = spawn('powershell.exe', ['-NoProfile', '-Command', '-'], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  stdoutBuffer = '';
  child.stdout.on('data', handleStdoutData);

  child.on('error', (err) => {
    if (worker === child) {
      worker = null;
      rejectAllPending(`PowerShell UIA worker error: ${err.message}`);
    }
  });

  child.on('exit', (code, signal) => {
    if (worker === child) {
      worker = null;
      rejectAllPending(`PowerShell UIA worker exited (code=${code}, signal=${signal})`);
    }
  });

  const bootstrapB64 = Buffer.from(POWERSHELL_BOOTSTRAP, 'utf-8').toString('base64');
  child.stdin.write(
    `Invoke-Expression ([System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('${bootstrapB64}')))\n`
  );
  worker = child;
  return child;
}

// Spawn the persistent PowerShell UIA worker once at module startup (Windows only).
if (process.platform === 'win32') {
  startWorker();
}

process.once('exit', () => {
  if (worker && !worker.killed) {
    worker.kill();
  }
});

export function shutdownUiaWorker(): void {
  const current = worker;
  worker = null;
  if (current && !current.killed) {
    current.stdin.end();
    current.kill();
  }
  rejectAllPending('PowerShell UIA worker shut down.');
}

export function runUiaCommand<T>(
  payload: Record<string, unknown>,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<T> {
  const activeWorker = startWorker();
  const id = randomUUID();

  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`UIA command '${String(payload.action)}' timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    pending.set(id, {
      resolve: (val) => resolve(val as T),
      reject,
      timer,
    });

    try {
      const payloadB64 = Buffer.from(JSON.stringify({ id, ...payload }), 'utf-8').toString('base64');
      activeWorker.stdin.write(`Invoke-Zyper "${payloadB64}"\n`);
    } catch (err) {
      clearTimeout(timer);
      pending.delete(id);
      worker = null;
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

export async function focusWindow(windowTitle: string): Promise<boolean> {
  if (!windowTitle.trim()) return false;
  return runUiaCommand<boolean>({ action: 'focusWindow', windowTitle });
}

export async function uiaClick(
  windowTitle: string,
  elementName: string
): Promise<UiaActionResult> {
  return runUiaCommand<UiaActionResult>({
    action: 'uiaClick',
    windowTitle,
    elementName,
  });
}

export async function uiaSetText(
  windowTitle: string,
  inputName: string,
  text: string
): Promise<UiaActionResult> {
  return runUiaCommand<UiaActionResult>({
    action: 'uiaSetText',
    windowTitle,
    inputName,
    text,
  });
}
