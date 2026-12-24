"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  ChevronRight,
  Globe,
  Layers,
  MousePointerClick,
  SlidersHorizontal,
} from "lucide-react";
import { EmeraldBeamGrid } from "@/components/emerald-beam-grid";
import { FramedSection } from "@/components/framed-section";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { cn } from "cn";

const USE_CASES = [
  {
    id: "workspaces",
    title: "Switch entire workspaces",
    description:
      'Say "open dev workspace" to launch VS Code, Windows Terminal, and pinned Chrome tabs in one coordinated sequence.',
    icon: Layers,
    previewTitle: "Workspace Orchestrator",
    badge: "open_workspace",
    command: '"Hyy Zypee, open my Deep Work workspace and close Slack"',
    metrics: [
      { label: "Apps Launched", value: "4 apps" },
      { label: "Wake Latency", value: "180 ms" },
      { label: "Active Mode", value: "SAPI + VAD" },
      { label: "Hotkey", value: "Ctrl+Shift+Z" },
    ],
    rows: [
      { name: "Visual Studio Code", tool: "launch_app", status: "Running" },
      { name: "Windows Terminal", tool: "launch_app", status: "Focused" },
      { name: "Google Chrome (CDP)", tool: "open_workspace", status: "Connected" },
      { name: "Slack Desktop", tool: "close_app", status: "Closed" },
    ],
  },
  {
    id: "desktop-ui",
    title: "Automate native Windows UI",
    description:
      "Focus any window, click accessibility buttons via Win32 UIA, or fall back to Gemini Vision coordinates when apps lack labels.",
    icon: MousePointerClick,
    previewTitle: "UIA + Vision Inspector",
    badge: "desktop_click_element",
    command: '"Hyy Zypee, focus Spotify and hit Play on Daily Mix"',
    metrics: [
      { label: "Primary Engine", value: "Win32 UIA" },
      { label: "Fallback", value: "Gemini Vision" },
      { label: "Target Match", value: "99.2%" },
      { label: "Input Mode", value: "SendInput" },
    ],
    rows: [
      { name: "desktop_focus_window", tool: "Spotify.exe", status: "Focused" },
      { name: "uiaEngine.findControl", tool: "Button[Play]", status: "Resolved" },
      { name: "visionEngine.locate", tool: "Fallback Ready", status: "Standby" },
      { name: "desktop_press_hotkey", tool: "Space", status: "Executed" },
    ],
  },
  {
    id: "chrome-cdp",
    title: "Control Chrome hands-free",
    description:
      "Navigate URLs, read clean page snapshots, click DOM nodes, fill forms, and scroll pages directly inside your active Chrome profile.",
    icon: Globe,
    previewTitle: "Chrome CDP Runner",
    badge: "browser_navigate",
    command: '"Hyy Zypee, open localhost:3000 and check console errors"',
    metrics: [
      { label: "Protocol", value: "Chrome CDP" },
      { label: "Driver", value: "Playwright" },
      { label: "DOM Snapshot", value: "38 nodes" },
      { label: "Active Tab", value: "Attached" },
    ],
    rows: [
      { name: "browser_navigate", tool: "localhost:3000", status: "200 OK" },
      { name: "browser_get_page_snapshot", tool: "A11y Tree", status: "Captured" },
      { name: "browser_click", tool: "button#deploy", status: "Clicked" },
      { name: "browser_scroll", tool: "deltaY: 640", status: "Scrolled" },
    ],
  },
  {
    id: "wake-settings",
    title: "Tune wake word & local keys",
    description:
      "Monitor live microphone RMS levels, swap in custom .onnx openWakeWord models, and manage Nebius, Groq, and Gemini keys locally.",
    icon: SlidersHorizontal,
    previewTitle: "Voice & Sidecar Console",
    badge: "zyper-listener.exe",
    command: '"Hyy Zypee, switch threshold to 0.25 and keep Redis on"',
    metrics: [
      { label: "Wake Phrase", value: "Hyy Zypee" },
      { label: "Threshold", value: "0.25" },
      { label: "STT Model", value: "whisper-v3" },
      { label: "Memory", value: "Redis :6379" },
    ],
    rows: [
      { name: "zyper_sapi.ps1", tool: "Windows SAPI", status: "Listening" },
      { name: "listener.py / .exe", tool: "Silero VAD", status: "Armed" },
      { name: "OPENWAKEWORD", tool: "custom .onnx", status: "Loaded" },
      { name: "Backend :5001", tool: "Express + TS", status: "Healthy" },
    ],
  },
];

export function UseCasesSection() {
  const [activeIndex, setActiveIndex] = useState(0);

  return (
    <FramedSection id="solutions" innerClassName="py-16 md:py-24">
      <div className="mb-12 max-w-2xl">
        <motion.p
          initial={{ opacity: 0, y: -20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ type: "spring", stiffness: 280, damping: 32 }}
          className="text-sm tracking-wide text-zinc-400 uppercase"
        >
          - USE CASES
        </motion.p>
        <motion.h2
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ type: "spring", stiffness: 240, damping: 30, delay: 0.08 }}
          className="mt-4 font-heading text-4xl font-medium text-zinc-50 md:text-[40px] md:leading-[50px]"
        >
          Put your Windows busywork on autopilot.
        </motion.h2>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 40 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.2 }}
        transition={{ type: "spring", stiffness: 220, damping: 30 }}
        className="grid grid-cols-1 overflow-hidden rounded-xl border border-zinc-800 bg-black lg:grid-cols-12"
      >
        <div className="flex flex-col border-b border-dashed border-zinc-800 lg:col-span-5 lg:border-r lg:border-b-0">
          {USE_CASES.map((item, idx) => {
            const Icon = item.icon;
            const isActive = idx === activeIndex;
            const isLast = idx === USE_CASES.length - 1;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIndex(idx)}
                className={cn(
                  "flex w-full cursor-pointer flex-col p-6 text-left transition-colors duration-200 hover:bg-zinc-950/60",
                  !isLast && "border-b border-dashed border-zinc-800"
                )}
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <span
                      className={cn(
                        "flex size-9 shrink-0 items-center justify-center rounded-md border transition-colors duration-200",
                        isActive
                          ? "border-zinc-700 bg-zinc-900 text-white"
                          : "border-zinc-800 bg-black text-zinc-50"
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span
                      className={cn(
                        "text-sm transition-colors duration-200 md:text-base",
                        isActive ? "font-medium text-white" : "text-zinc-300"
                      )}
                    >
                      {item.title}
                    </span>
                  </div>
                  <ChevronRight
                    className={cn(
                      "size-4 shrink-0 text-zinc-500 transition-transform duration-300 ease-out",
                      isActive && "rotate-90 text-white"
                    )}
                  />
                </div>

                <div
                  className={cn(
                    "grid transition-all duration-300 ease-out",
                    isActive
                      ? "mt-3 grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0"
                  )}
                >
                  <div className="overflow-hidden pl-12.5">
                    <p className="text-sm leading-relaxed text-zinc-400">
                      {item.description}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="relative flex items-center justify-center overflow-hidden p-6 md:p-8 lg:col-span-7">
          <EmeraldBeamGrid variant="preview" />

          <div className="relative z-10 aspect-[1645/956] w-full overflow-hidden rounded-md border border-zinc-900 bg-zinc-950/95 shadow-2xl">
            {USE_CASES.map((item, idx) => {
              const isActive = idx === activeIndex;
              return (
                <div
                  key={item.id}
                  aria-hidden={!isActive}
                  className={cn(
                    "absolute inset-0 flex flex-col justify-between p-4 transition-all duration-300 ease-in-out md:p-5",
                    isActive
                      ? "z-10 scale-100 opacity-100"
                      : "pointer-events-none z-0 scale-[0.985] opacity-0"
                  )}
                >
                  {/* Top window bar */}
                  <div className="flex items-center justify-between border-b border-dashed border-zinc-800 pb-3">
                    <div className="flex items-center gap-2">
                      <span className="size-2 rounded-full bg-emerald-400" />
                      <span className="font-heading text-xs font-medium text-zinc-100 md:text-sm">
                        {item.previewTitle}
                      </span>
                    </div>
                    <Badge
                      variant="outline"
                      className="border-zinc-800 bg-black font-mono text-[10px] text-emerald-400"
                    >
                      {item.badge}
                    </Badge>
                  </div>

                  {/* Voice Command Pill */}
                  <div className="my-2.5 flex items-center justify-between rounded-md border border-zinc-800 bg-black/90 px-3 py-2">
                    <span className="truncate font-mono text-[11px] text-zinc-300 md:text-xs">
                      {item.command}
                    </span>
                    <span className="ml-2 shrink-0 rounded bg-emerald-400/15 px-1.5 py-0.5 font-mono text-[10px] text-emerald-400">
                      LIVE
                    </span>
                  </div>

                  {/* 4 KPI Cards */}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {item.metrics.map((metric) => (
                      <div
                        key={metric.label}
                        className="rounded-md border border-zinc-800/90 bg-black/80 px-2.5 py-2"
                      >
                        <p className="text-[10px] text-zinc-500">
                          {metric.label}
                        </p>
                        <p className="mt-0.5 truncate font-mono text-xs font-medium text-zinc-100">
                          {metric.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  <Separator className="my-2.5 bg-zinc-900" />

                  {/* Execution Table */}
                  <div className="flex flex-col gap-1.5">
                    {item.rows.map((row) => (
                      <div
                        key={row.name}
                        className="flex items-center justify-between rounded border border-zinc-900 bg-black/60 px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="truncate font-mono text-zinc-200">
                          {row.name}
                        </span>
                        <div className="flex items-center gap-3">
                          <span className="hidden font-mono text-zinc-500 sm:inline">
                            {row.tool}
                          </span>
                          <span className="rounded border border-emerald-400/20 bg-emerald-400/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-400">
                            {row.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </motion.div>
    </FramedSection>
  );
}
