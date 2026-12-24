"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useInView, useSpring } from "framer-motion";
import { Check } from "lucide-react";
import { FramedSection } from "@/components/framed-section";
import { Badge } from "@/components/ui/badge";
import { cn } from "cn";

function AnimatedPrice({ value }: { value: number }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const spring = useSpring(0, { stiffness: 45, damping: 18, mass: 1 });
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const unsubscribe = spring.on("change", (latest) => {
      setDisplay(Math.round(latest));
    });
    return unsubscribe;
  }, [spring]);

  useEffect(() => {
    if (inView) {
      spring.set(value);
    }
  }, [inView, value, spring]);

  return (
    <span ref={ref} className="tabular-nums">
      ${display}
    </span>
  );
}

const PLANS = [
  {
    name: "Open Core",
    annualPrice: 0,
    monthlyPrice: 0,
    description: "MIT-licensed Windows app & BYOK local keys.",
    cta: "Download Free",
    popular: false,
    features: [
      "Always-on 'Hyy Zypee' & Ctrl+Shift+Z",
      "Windows SAPI + Silero VAD sidecar",
      "App launcher & multi-app workspaces",
      "Win32 UIA & Chrome CDP automation",
      "Bring your own Nebius, Groq & Gemini keys",
    ],
  },
  {
    name: "Zyper Pro",
    annualPrice: 12,
    monthlyPrice: 15,
    description: "Managed cloud voice, vision & reasoning credits.",
    cta: "Start Building",
    popular: true,
    features: [
      "Everything in Open Core, zero API setup",
      "Managed Groq Whisper large-v3 STT",
      "Nebius LLM multi-step tool loop credits",
      "Gemini Vision fallback coordinate pool",
      "Encrypted cloud sync for workspace presets",
    ],
  },
  {
    name: "Team",
    annualPrice: 39,
    monthlyPrice: 49,
    description: "Shared desktop automations across engineering teams.",
    cta: "Get Started",
    popular: false,
    features: [
      "Unlimited shared workspace definitions",
      "Custom .onnx wake-word model packaging",
      "Signed .exe & .msi silent enterprise builds",
      "Redis session clustering & audit logs",
      "Dedicated onboarding & SLA support",
    ],
  },
];

interface PricingSectionProps {
  onOpenDownload: () => void;
}

export function PricingSection({ onOpenDownload }: PricingSectionProps) {
  const [billing, setBilling] = useState<"annually" | "monthly">("annually");

  return (
    <FramedSection id="pricing" innerClassName="pt-16 md:pt-24 pb-0">
      <div className="mb-14 flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
        <div>
          <motion.p
            initial={{ opacity: 0, y: -20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ type: "spring", stiffness: 280, damping: 32 }}
            className="text-sm tracking-wide text-zinc-400 uppercase"
          >
            - PRICING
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
            className="mt-4 max-w-md font-heading text-4xl font-medium text-zinc-50 md:text-[40px] md:leading-[50px]"
          >
            Simple pricing for every stage of automation.
          </motion.h2>

          <div className="mt-8 inline-flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBilling("annually")}
              className={cn(
                "inline-flex cursor-pointer items-center gap-2 rounded-sm px-4 py-2 text-sm transition-colors",
                billing === "annually"
                  ? "border border-zinc-800 bg-zinc-950 text-white"
                  : "border border-transparent text-white/60 hover:text-white"
              )}
            >
              <span>Annually</span>
              <Badge
                variant="secondary"
                className="rounded-sm bg-zinc-900 px-1.5 py-0.5 text-[11px] font-normal text-emerald-400"
              >
                SAVE 20%
              </Badge>
            </button>
            <button
              type="button"
              onClick={() => setBilling("monthly")}
              className={cn(
                "inline-flex cursor-pointer items-center rounded-sm px-4 py-2 text-sm transition-colors",
                billing === "monthly"
                  ? "border border-zinc-800 bg-zinc-950 text-white"
                  : "border border-transparent text-white/60 hover:text-white"
              )}
            >
              Monthly
            </button>
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:items-end lg:text-right">
          <p className="max-w-sm text-sm leading-relaxed text-zinc-400">
            Run locally for free under MIT with your own API keys, or upgrade
            for zero-config managed voice and vision inference.
          </p>
          <div className="inline-flex items-center gap-2 text-sm text-zinc-300">
            <span className="flex size-5 items-center justify-center rounded-sm border border-zinc-800 bg-zinc-950 text-emerald-400">
              <Check className="size-3.5" />
            </span>
            <span>14-day free trial on Pro &amp; Team</span>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-5xl grid-cols-1 md:grid-cols-3">
        {PLANS.map((plan, idx) => {
          const price =
            billing === "annually" ? plan.annualPrice : plan.monthlyPrice;

          return (
            <motion.div
              key={plan.name}
              initial={{ opacity: 0, y: 40 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{
                type: "spring",
                stiffness: 240,
                damping: 30,
                delay: idx * 0.08,
              }}
              className={cn(
                "relative flex flex-col justify-between p-8 md:p-10",
                plan.popular
                  ? "border border-dashed border-zinc-800 bg-zinc-950/35 md:border-b-0"
                  : "max-md:border max-md:border-dashed max-md:border-zinc-800"
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-medium text-zinc-50">
                    {plan.name}
                  </h3>
                  {plan.popular && (
                    <Badge className="rounded-sm bg-emerald-400 px-2.5 py-0.5 text-xs font-normal text-black hover:bg-emerald-400">
                      Most Popular
                    </Badge>
                  )}
                </div>

                <div className="mt-6 flex items-baseline gap-1">
                  <span className="font-heading text-4xl font-medium text-white md:text-5xl">
                    <AnimatedPrice value={price} />
                  </span>
                  <span className="text-sm text-zinc-400">/month</span>
                </div>

                <p className="mt-3 text-sm text-zinc-400">{plan.description}</p>

                <ul className="mt-8 flex flex-col gap-3.5">
                  {plan.features.map((feat) => (
                    <li
                      key={feat}
                      className="flex items-start gap-2.5 text-sm text-zinc-300"
                    >
                      <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={onOpenDownload}
                className={cn(
                  "mt-10 w-full cursor-pointer rounded-sm px-5 py-2.5 text-sm transition-colors duration-200",
                  plan.popular
                    ? "bg-white font-medium text-zinc-800 hover:bg-zinc-200"
                    : "border border-zinc-800 bg-black font-normal text-zinc-100 hover:border-zinc-700 hover:bg-zinc-950"
                )}
              >
                {plan.cta}
              </button>
            </motion.div>
          );
        })}
      </div>
    </FramedSection>
  );
}
