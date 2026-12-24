"use client";

import { motion } from "framer-motion";
import { Star } from "lucide-react";
import { FramedSection } from "@/components/framed-section";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { cn } from "cn";

const TESTIMONIALS = [
  {
    quote:
      "Saying 'Hyy Zypee, open my coding workspace' launches VS Code, Terminal, and my dev server tabs before my coffee finishes pouring.",
    name: "Daniel Brooks",
    role: "Staff Platform Engineer",
    initials: "DB",
  },
  {
    quote:
      "Having Win32 UI Automation with Gemini Vision as a fallback means even legacy Windows desktop apps become voice-controllable.",
    name: "Maya Chen",
    role: "Desktop Automation Lead",
    initials: "MC",
  },
  {
    quote:
      "The SAPI plus Silero VAD sidecar stays completely silent on CPU until I speak, and Groq Whisper catches technical terms accurately.",
    name: "Alex Morgan",
    role: "Principal Systems Architect",
    initials: "AM",
  },
  {
    quote:
      "Chrome CDP tools let Zyper inspect live DOM snapshots and test local forms hands-free without flaky coordinate guessing.",
    name: "Sarah Mitchell",
    role: "QA Engineering Manager",
    initials: "SM",
  },
  {
    quote:
      "Dropping in our custom .onnx wake model and keeping Redis session memory local gave our team fast, private desktop workflows.",
    name: "Noah Williams",
    role: "AI Tooling Engineer",
    initials: "NW",
  },
  {
    quote:
      "Packaging the Express backend, React Electron UI, and zyper-listener.exe into a single NSIS installer made team rollout effortless.",
    name: "Christofer Levin",
    role: "Product Operations",
    initials: "CL",
  },
];

export function TestimonialsSection() {
  return (
    <FramedSection id="testimonials" innerClassName="px-0 md:px-0 lg:px-0 xl:px-0">
      <div className="border-b border-dashed border-zinc-800 px-4 py-16 text-center md:px-16 md:py-24 lg:px-24 xl:px-32">
        <motion.p
          initial={{ opacity: 0, y: -20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ type: "spring", stiffness: 280, damping: 32 }}
          className="text-sm tracking-wide text-zinc-400 uppercase"
        >
          - TESTIMONIALS
        </motion.p>
        <motion.h2
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ type: "spring", stiffness: 240, damping: 30, delay: 0.08 }}
          className="mx-auto mt-4 max-w-xl font-heading text-4xl font-medium text-zinc-50 md:text-[40px] md:leading-[50px]"
        >
          What builders are saying about Zyper
        </motion.h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
        {TESTIMONIALS.map((item, idx) => {
          const isLastMobile = idx === TESTIMONIALS.length - 1;
          const isLastRowMd = idx >= TESTIMONIALS.length - 2;
          const isLastRowLg = idx >= TESTIMONIALS.length - 3;

          return (
            <motion.div
              key={item.name}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                type: "spring",
                stiffness: 240,
                damping: 32,
                delay: (idx % 3) * 0.08,
              }}
              className={cn(
                "flex flex-col justify-between gap-8 border-dashed border-zinc-800 p-8 transition-colors duration-200 hover:bg-zinc-950/50 md:p-10",
                idx % 2 === 0 && "md:max-lg:border-r",
                idx % 3 !== 2 && "lg:border-r",
                !isLastMobile && "border-b",
                isLastRowMd && "md:max-lg:border-b-0",
                isLastRowLg && "lg:border-b-0"
              )}
            >
              <div className="flex flex-col gap-5">
                <div className="flex items-center gap-1" aria-label="5 out of 5 stars">
                  {Array.from({ length: 5 }).map((_, starIdx) => (
                    <Star
                      key={starIdx}
                      className="size-4 fill-[#00D492] text-[#00D492]"
                    />
                  ))}
                </div>
                <p className="text-sm leading-relaxed text-zinc-300">
                  &ldquo;{item.quote}&rdquo;
                </p>
              </div>

              <div className="flex items-center gap-3.5 border-t border-zinc-900 pt-5">
                <Avatar className="size-11 border border-zinc-800 bg-zinc-950">
                  <AvatarFallback className="bg-zinc-950 font-heading text-xs font-medium text-emerald-400">
                    {item.initials}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <h3 className="text-sm font-normal text-zinc-50">
                    {item.name}
                  </h3>
                  <p className="text-xs text-zinc-400">{item.role}</p>
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>
    </FramedSection>
  );
}
