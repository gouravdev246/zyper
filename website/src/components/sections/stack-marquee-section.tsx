"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { FramedSection } from "@/components/framed-section";

const STACK_LOGOS = [
  {
    name: "Windows 11",
    svg: (
      <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden="true">
        <path d="M2 3.5h9.5v8H2v-8Zm10.5 0H22v8h-9.5v-8ZM2 12.5h9.5v8H2v-8Zm10.5 0H22v8h-9.5v-8Z" />
      </svg>
    ),
  },
  {
    name: "Electron",
    svg: (
      <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="1.6" aria-hidden="true">
        <ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(30 12 12)" />
        <ellipse cx="12" cy="12" rx="9.5" ry="4" transform="rotate(-30 12 12)" />
        <circle cx="12" cy="12" r="2" className="fill-current" />
      </svg>
    ),
  },
  {
    name: "Groq Whisper",
    svg: (
      <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="M4 12v0M8 8v8M12 5v14M16 8v8M20 12v0" />
      </svg>
    ),
  },
  {
    name: "Gemini Vision",
    svg: (
      <svg viewBox="0 0 24 24" className="size-5 fill-current" aria-hidden="true">
        <path d="M12 2c.6 4.9 4.9 9.4 10 10-5.1.6-9.4 5.1-10 10-.6-4.9-4.9-9.4-10-10 5.1-.6 9.4-5.1 10-10Z" />
      </svg>
    ),
  },
  {
    name: "Chrome CDP",
    svg: (
      <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="1.7" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="3.5" />
        <path d="M12 8.5h8.2M8.9 13.7l-4.1-7.1M15.1 13.7l-4.1 7.1" />
      </svg>
    ),
  },
  {
    name: "Silero VAD",
    svg: (
      <svg viewBox="0 0 24 24" className="size-5 fill-none stroke-current" strokeWidth="1.8" aria-hidden="true">
        <path d="M3 12h3l2.5-6 3.5 12 3-9 2 3h4" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
];

export function StackMarqueeSection() {
  const [paused, setPaused] = useState(false);

  return (
    <FramedSection innerClassName="px-0 md:px-0 lg:px-0 xl:px-0">
      <div className="border-b border-dashed border-zinc-800 px-4 py-6 text-center md:px-16">
        <p className="text-sm text-zinc-400">
          Built on low-latency voice, vision, and Windows automation.
        </p>
      </div>

      <div
        className="mx-auto max-w-5xl overflow-hidden py-10 [mask-image:linear-gradient(to_right,transparent,black_10%,black_90%,transparent)]"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <motion.div
          className="flex w-max items-center gap-16 md:gap-22"
          animate={paused ? undefined : { x: ["0%", "-50%"] }}
          transition={{
            duration: 22,
            repeat: Infinity,
            ease: "linear",
          }}
        >
          {[...STACK_LOGOS, ...STACK_LOGOS, ...STACK_LOGOS, ...STACK_LOGOS].map(
            (item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                className="flex shrink-0 items-center gap-2.5 text-zinc-400 transition-colors hover:text-zinc-100"
              >
                {item.svg}
                <span className="font-heading text-lg font-medium tracking-tight">
                  {item.name}
                </span>
              </div>
            )
          )}
        </motion.div>
      </div>
    </FramedSection>
  );
}
