"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { FramedSection } from "@/components/framed-section";
import { cn } from "cn";

const FAQS = [
  {
    q: "What is Zyper?",
    a: "Zyper is an always-on Windows desktop and voice AI agent built with Electron, React, Express, and a low-CPU local voice sidecar. Say 'Hyy Zypee' or press Ctrl+Shift+Z to launch apps, arrange workspaces, click Windows UIs, and automate Chrome.",
  },
  {
    q: "How does the 'Hyy Zypee' wake word work?",
    a: "By default, Zyper runs a lightweight Windows SAPI watcher alongside Silero VAD speech endpointing in a local sidecar. Once triggered, it plays weakupsound.mp3, records your spoken command until silence, and transcribes it via Groq Whisper large-v3.",
  },
  {
    q: "Which Windows apps and browsers can Zyper control?",
    a: "Zyper manages any Start Menu app or running Windows process, controls native Win32/UIA windows with Gemini Vision coordinate fallback, and automates live Google Chrome tabs over Chrome DevTools Protocol (Playwright CDP).",
  },
  {
    q: "Can I run Zyper with my own API keys?",
    a: "Yes. Zyper is MIT-licensed and supports BYOK configuration via backend/.env or the built-in Settings screen for NEBIUS_API_KEY, GROQ_API_KEY, GOOGLE_API_KEY, custom .onnx wake models, and optional local Redis memory.",
  },
  {
    q: "How are standalone Windows installers packaged?",
    a: "Running 'npm run dist' inside desktop/ bundles the React frontend, esbuild-compiled Express backend, and PyInstaller-packaged zyper-listener.exe into standalone NSIS (.exe) and MSI (.msi) installers with no Node.js or Python prerequisites.",
  },
];

export function FaqSection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <FramedSection id="faqs" innerClassName="py-16 md:py-24">
      <div className="flex flex-col justify-between gap-10 lg:flex-row lg:gap-16">
        <div className="max-w-sm">
          <motion.p
            initial={{ opacity: 0, y: -20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ type: "spring", stiffness: 280, damping: 32 }}
            className="text-sm tracking-wide text-zinc-400 uppercase"
          >
            - FAQs
          </motion.p>
          <motion.h2
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.4 }}
            transition={{
              type: "spring",
              stiffness: 240,
              damping: 30,
              delay: 0.08,
            }}
            className="mt-4 font-heading text-4xl font-medium text-zinc-50 md:text-[40px] md:leading-[50px]"
          >
            Questions about Zyper?
          </motion.h2>
        </div>

        <div className="w-full lg:max-w-xl">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <motion.div
                key={item.q}
                initial={{ opacity: 0, y: 24 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{
                  type: "spring",
                  stiffness: 240,
                  damping: 32,
                  delay: idx * 0.06,
                }}
                className="border-b border-dashed border-zinc-800"
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 py-5 text-left transition-colors"
                >
                  <h3 className="text-sm font-normal text-zinc-100">
                    {item.q}
                  </h3>
                  <ChevronDown
                    className={cn(
                      "size-[18px] shrink-0 text-zinc-500 transition-transform duration-300 ease-in-out",
                      isOpen && "rotate-180 text-white"
                    )}
                  />
                </button>
                <div
                  className={cn(
                    "grid transition-all duration-300 ease-out",
                    isOpen
                      ? "grid-rows-[1fr] pb-5 opacity-100"
                      : "grid-rows-[0fr] opacity-0"
                  )}
                >
                  <div className="overflow-hidden">
                    <p className="text-sm leading-relaxed text-zinc-400">
                      {item.a}
                    </p>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </FramedSection>
  );
}
