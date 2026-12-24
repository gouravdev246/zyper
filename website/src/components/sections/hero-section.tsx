"use client";

import { motion } from "framer-motion";
import { ArrowUpRight, Sparkle } from "lucide-react";
import { EmeraldBeamGrid } from "@/components/emerald-beam-grid";
import { FramedSection } from "@/components/framed-section";
import { ShaderHeroHeading } from "@/components/shader-hero-heading";

interface HeroSectionProps {
  onOpenDownload: () => void;
}

export function HeroSection({ onOpenDownload }: HeroSectionProps) {
  return (
    <FramedSection innerClassName="relative flex min-h-[calc(100vh-73px)] flex-col items-center justify-center overflow-hidden py-12 md:py-16">
      <EmeraldBeamGrid variant="hero" />

      <div className="relative z-10 flex flex-col items-center text-center">
        <motion.div
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 280, damping: 32 }}
          className="mb-8 inline-flex items-center gap-2.5 rounded-full border border-zinc-800 bg-black/70 py-2 pr-4 pl-3 text-sm text-zinc-200 backdrop-blur-xs transition-colors hover:border-zinc-700"
        >
          <Sparkle className="size-4 fill-zinc-50 text-zinc-50" />
          <span>Always-on voice &amp; desktop AI for Windows</span>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            type: "spring",
            stiffness: 240,
            damping: 32,
            delay: 0.08,
          }}
          className="w-full max-w-[712px]"
        >
          <ShaderHeroHeading
            line1="Speak once. Let Zyper"
            line2="run your desktop."
          />
        </motion.div>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            type: "spring",
            stiffness: 240,
            damping: 32,
            delay: 0.16,
          }}
          className="mt-6 max-w-[510px] text-base leading-relaxed text-zinc-400"
        >
          Say{" "}
          <span className="font-mono text-zinc-200">&ldquo;Hyy Zypee&rdquo;</span>{" "}
          or press{" "}
          <kbd className="rounded border border-zinc-800 bg-zinc-950 px-1.5 py-0.5 font-mono text-xs text-zinc-200">
            Ctrl+Shift+Z
          </kbd>{" "}
          anywhere on Windows to launch apps, arrange workspaces, click native
          UIs, and automate Chrome.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            type: "spring",
            stiffness: 240,
            damping: 32,
            delay: 0.24,
          }}
          className="mt-10 flex flex-wrap items-center justify-center gap-5"
        >
          <button
            type="button"
            onClick={onOpenDownload}
            className="group inline-flex cursor-pointer items-center gap-2 rounded-sm bg-white px-6 py-3 text-sm font-medium text-zinc-800 transition-colors duration-200 hover:bg-zinc-200"
          >
            <span>Start Building</span>
            <ArrowUpRight className="size-5 transition-transform duration-300 ease-out group-hover:translate-x-0.5 group-hover:rotate-45" />
          </button>

          <a
            href="#solutions"
            className="group inline-flex h-[44px] items-center justify-center overflow-hidden rounded-sm border border-zinc-800 bg-black px-6 text-sm font-normal text-zinc-100 transition-colors hover:border-zinc-700 hover:bg-zinc-950"
          >
            <span className="relative flex h-5 flex-col overflow-hidden">
              <span className="flex h-5 items-center transition-transform duration-400 ease-out group-hover:-translate-y-full">
                Explore Capabilities
              </span>
              <span
                aria-hidden="true"
                className="flex h-5 items-center text-emerald-400 transition-transform duration-400 ease-out group-hover:-translate-y-full"
              >
                Explore Capabilities
              </span>
            </span>
          </a>
        </motion.div>
      </div>
    </FramedSection>
  );
}
