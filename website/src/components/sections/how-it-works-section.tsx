"use client";

import { motion } from "framer-motion";
import {
  Activity,
  AudioWaveform,
  Cpu,
  Globe,
  LayoutGrid,
  ScanEye,
} from "lucide-react";
import { FramedSection } from "@/components/framed-section";
import { cn } from "cn";

const STEPS = [
  {
    title: 'Say "Hyy Zypee" Anywhere',
    description:
      "An always-on Windows SAPI and openWakeWord sidecar runs quietly in your tray, chiming on detection with minimal CPU overhead.",
    icon: AudioWaveform,
  },
  {
    title: "Capture & Transcribe Instantly",
    description:
      "Silero VAD detects speech endpoints until silence, then streams WAV audio to Groq Whisper large-v3 for rapid command transcription.",
    icon: Cpu,
  },
  {
    title: "Launch Apps & Workspaces",
    description:
      "Open Start apps, inspect running processes, close distractions, or spin up saved multi-app workspaces from one natural phrase.",
    icon: LayoutGrid,
  },
  {
    title: "Win32 UIA & Vision Clicks",
    description:
      "Focuses windows and clicks native controls via Windows UI Automation, with Gemini Vision coordinate fallback for custom UIs.",
    icon: ScanEye,
  },
  {
    title: "Control Chrome Over CDP",
    description:
      "Navigates live Chrome tabs, extracts structured DOM snapshots, clicks elements, types text, and scrolls using Playwright CDP.",
    icon: Globe,
  },
  {
    title: "Reason With Persistent Memory",
    description:
      "Nebius LLM orchestrates multi-step desktop and browser tool loops while optional Redis preserves short-term conversation context.",
    icon: Activity,
  },
];

export function HowItWorksSection() {
  return (
    <FramedSection id="product" innerClassName="px-0 md:px-0 lg:px-0 xl:px-0">
      <div className="border-b border-dashed border-zinc-800 px-4 py-16 text-center md:px-16 md:py-24 lg:px-24 xl:px-32">
        <motion.p
          initial={{ opacity: 0, y: -20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ type: "spring", stiffness: 280, damping: 32 }}
          className="text-sm tracking-wide text-zinc-400 uppercase"
        >
          - HOW ZYPER WORKS
        </motion.p>
        <motion.h2
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ type: "spring", stiffness: 240, damping: 30, delay: 0.08 }}
          className="mx-auto mt-4 max-w-2xl font-heading text-4xl font-medium text-zinc-50 md:text-[40px] md:leading-[50px]"
        >
          From voice command to desktop action in milliseconds
        </motion.h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2">
        {STEPS.map((step, idx) => {
          const Icon = step.icon;
          const isLeftCol = idx % 2 === 0;
          const isLastRowDesktop = idx >= STEPS.length - 2;
          const isLastItem = idx === STEPS.length - 1;

          return (
            <motion.div
              key={step.title}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{
                type: "spring",
                stiffness: 240,
                damping: 32,
                delay: (idx % 2) * 0.08,
              }}
              className={cn(
                "flex flex-col gap-4 border-dashed border-zinc-800 p-8 transition-colors duration-200 hover:bg-zinc-950/50 md:p-12",
                isLeftCol && "md:border-r",
                !isLastItem && "border-b",
                isLastRowDesktop && "md:border-b-0"
              )}
            >
              <div className="flex size-10 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950 text-emerald-400">
                <Icon className="size-5" />
              </div>
              <h3 className="text-base font-normal tracking-tight text-zinc-50">
                {step.title}
              </h3>
              <p className="text-sm leading-relaxed text-zinc-400">
                {step.description}
              </p>
            </motion.div>
          );
        })}
      </div>
    </FramedSection>
  );
}
