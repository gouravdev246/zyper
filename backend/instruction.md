Implement macOS support for my Zyper desktop agent (TypeScript, Node.js, Express, Electron, LangChain.js) alongside my existing Windows implementation using a clean `process.platform` adapter pattern.

File Structure:
Create the following files inside `backend/src/tools/macOS`:
1. `macAppDiscovery.ts` — discover installed macOS apps
2. `macOsController.ts` — open and close macOS apps
3. `macDesktopEngine.ts` — focus windows, UI automation, typing, and hotkeys via AppleScript

Then wire them into my existing platform-agnostic service layer (`osController.ts` and `desktopTools.ts`) using `process.platform === "darwin"` so my LangChain tools (`open_app`, `close_app`, `activate_workspace`, `desktop_focus_window`, `desktop_click_element`, `desktop_type_text`, `desktop_press_hotkey`) work unchanged on both Windows and macOS.

Requirements:

1. `macAppDiscovery.ts`:
- Export `getInstalledAppsMac(): Promise<Array<{ name: string; path: string }>>`
- Scan `/Applications`, `/System/Applications`, and `~/Applications` for `.app` bundles (non-recursive or 1 level deep inside Utilities/folders).
- Return normalized app names (stripping `.app`) and full bundle paths.
- Cache the results in memory with a helper `refreshMacAppCache()` so GET API calls return in <10ms.

2. `macOsController.ts`:
- Use `execFile` from `child_process` (never string-interpolated shell `exec` where avoidable) to prevent command injection.
- Export:
  - `openAppMac(appName: string): Promise<{ success: boolean; message: string }>` — launches the app via `execFile("open", ["-a", appName])`.
  - `closeAppMac(appName: string, force?: boolean): Promise<{ success: boolean; message: string }>`
    - Maintain a `PROTECTED_APPS_MAC` set (e.g., `"Finder"`, `"System Settings"`, `"WindowServer"`, `"Dock"`) and refuse to close them.
    - Graceful close (`force = false`): run `execFile("osascript", ["-e", \`quit app "${safeName}"\`])` so apps can prompt to save unsaved work.
    - Force close (`force = true`): run `execFile("killall", ["-9", safeName])`.

3. `macDesktopEngine.ts`:
- Use `execFile("osascript", ["-e", script])` with AppleScript `System Events`.
- Export:
  - `focusWindowMac(appName: string): Promise<boolean>` — activates the app via `tell application "${appName}" to activate`.
  - `macClickElement(appName: string, elementName: string): Promise<{ success: boolean; error?: string }>` — finds and clicks a button/menu item by name inside `tell process "${appName}"`.
  - `macTypeText(text: string, pressEnter?: boolean): Promise<void>` — escapes quotes/backslashes and types via `keystroke` (and `key code 36` if `pressEnter` is true).
  - `macPressHotkey(keys: string): Promise<void>` — maps readable strings like `'CMD+S'`, `'CMD+L'`, `'CMD+Q'`, `'CMD+SPACE'`, `'TAB'`, `'ENTER'`, `'ESC'` to AppleScript `keystroke` / `key code` using `{command down, shift down, option down, control down}`.

4. Electron Permissions Check (`electron/main.ts` snippet):
- Add a helper using `systemPreferences.isTrustedAccessibilityClient(true)` and `systemPreferences.askForMediaAccess("microphone")` on `darwin` to alert the user cleanly if Accessibility or Microphone permissions are missing.

Constraints:
- Strict TypeScript with clean types and no `any`.
- Do not break or remove any existing Windows (`win32`) code—gate macOS logic strictly behind `process.platform === "darwin"`.
- Properly escape all strings passed into AppleScript and return structured status objects on failure (e.g., when an app is not running or Accessibility permission is denied).