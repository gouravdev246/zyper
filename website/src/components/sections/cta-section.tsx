"use client";

import { motion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { EmeraldBeamGrid } from "@/components/emerald-beam-grid";
import { FramedSection } from "@/components/framed-section";

interface CtaSectionProps {
  onOpenDownload: () => void;
}

export function CtaSection({ onOpenDownload }: CtaSectionProps) {
  return (
    <FramedSection
      id="cta"
      innerClassName="relative flex min-h-[429px] flex-col items-center justify-center overflow-hidden py-24 text-center"
    >
      <EmeraldBeamGrid variant="cta" />

      <div className="relative z-10 flex max-w-2xl flex-col items-center">
        <motion.h2
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ type: "spring", stiffness: 240, damping: 30 }}
          className="font-heading text-4xl font-medium text-zinc-50 md:text-[40px] md:leading-[50px]"
        >
          Ready to Automate your Desktop?
        </motion.h2>
        <motion.p
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{
            type: "spring",
            stiffness: 240,
            damping: 30,
            delay: 0.08,
          }}
          className="mt-4 max-w-md text-base leading-relaxed text-zinc-400"
        >
          Install Zyper on Windows 10/11 or clone the MIT repo and command your
          apps, UIs, and Chrome tabs by voice.
        </motion.p>

        <motion.button
          type="button"
          onClick={onOpenDownload}
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{
            type: "spring",
            stiffness: 240,
            damping: 30,
            delay: 0.16,
          }}
          className="group mt-8 inline-flex cursor-pointer items-center gap-2 rounded-sm bg-white px-6 py-3 text-sm font-medium text-zinc-800 transition-colors duration-200 hover:bg-zinc-200"
        >
          <span>Start Building</span>
          <ArrowUpRight className="size-[18px] transition-transform duration-300 ease-out group-hover:translate-x-0.5 group-hover:rotate-45" />
        </motion.button>
      </div>
    </FramedSection>
  );
}
