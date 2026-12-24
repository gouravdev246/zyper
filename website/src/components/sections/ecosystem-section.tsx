"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  AppWindow,
  Bot,
  Code2,
  Cpu,
  Database,
  FileCode2,
  FolderKanban,
  GitBranch,
  Globe,
  Keyboard,
  Mic,
  Monitor,
  ScanEye,
  Sparkles,
  Terminal,
} from "lucide-react";
import { FramedSection } from "@/components/framed-section";

const ROW_1 = [
  { name: "Windows 11", icon: Monitor },
  { name: "Chrome CDP", icon: Globe },
  { name: "VS Code", icon: Code2 },
  { name: "Terminal", icon: Terminal },
  { name: "GitHub", icon: GitBranch },
];

const ROW_2 = [
  { name: "Groq Whisper", icon: Mic },
  { name: "Gemini Vision", icon: ScanEye },
  { name: "Nebius LLM", icon: Sparkles },
  { name: "Redis Memory", icon: Database },
  { name: "Playwright", icon: Bot },
];

const ROW_3 = [
  { name: "Win32 UIA", icon: AppWindow },
  { name: "Silero VAD", icon: Cpu },
  { name: "Workspaces", icon: FolderKanban },
  { name: "Hotkeys", icon: Keyboard },
  { name: "Electron UI", icon: FileCode2 },
];

function MarqueeRow({
  items,
  reverse = false,
}: {
  items: typeof ROW_1;
  reverse?: boolean;
}) {
  const [paused, setPaused] = useState(false);

  return (
    <div
      className="overflow-hidden"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <motion.div
        className="flex w-max items-center gap-3"
        animate={
          paused
            ? undefined
            : { x: reverse ? ["-50%", "0%"] : ["0%", "-50%"] }
        }
        transition={{
          duration: 22,
          repeat: Infinity,
          ease: "linear",
        }}
      >
        {[...items, ...items, ...items, ...items].map((item, idx) => {
          const Icon = item.icon;
          return (
            <div
              key={`${item.name}-${idx}`}
              title={item.name}
              className="group flex size-16 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 text-zinc-300 transition-colors duration-200 hover:border-zinc-700 hover:bg-zinc-900 hover:text-emerald-400 md:size-20"
            >
              <Icon className="size-6 transition-transform duration-200 group-hover:scale-105" />
              <span className="max-w-[90%] truncate text-[9px] text-zinc-500 group-hover:text-zinc-300">
                {item.name}
              </span>
            </div>
          );
        })}
      </motion.div>
    </div>
  );
}

interface EcosystemSectionProps {
  onOpenDownload: () => void;
}

export function EcosystemSection({ onOpenDownload }: EcosystemSectionProps) {
  return (
    <FramedSection id="integrations" innerClassName="py-16 md:py-24">
      <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-8">
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.35 }}
          transition={{ type: "spring", stiffness: 240, damping: 30 }}
          className="flex flex-col items-start lg:col-span-6"
        >
          <p className="text-sm tracking-wide text-zinc-400 uppercase">
            - INTEGRATIONS
          </p>
          <h2 className="mt-4 max-w-lg font-heading text-4xl font-medium text-zinc-50 md:text-[40px] md:leading-[50px]">
            Connect Zyper to the tools already on your PC.
          </h2>
          <p className="mt-4 max-w-md text-base leading-relaxed text-zinc-400">
            Control installed Windows apps, native accessibility trees, Chrome
            tabs, local wake-word models, and cloud inference from one voice
            command.
          </p>
          <button
            type="button"
            onClick={onOpenDownload}
            className="mt-8 inline-flex cursor-pointer items-center justify-center rounded-sm bg-white px-6 py-3 text-sm font-medium text-zinc-800 transition-colors duration-200 hover:bg-zinc-200"
          >
            Explore integrations
          </button>
        </motion.div>

        <div className="flex flex-col gap-3 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)] lg:col-span-6">
          <MarqueeRow items={ROW_1} reverse />
          <MarqueeRow items={ROW_2} />
          <MarqueeRow items={ROW_3} reverse />
        </div>
      </div>
    </FramedSection>
  );
}
