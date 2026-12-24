"use client";

import { motion } from "framer-motion";
import { cn } from "cn";

const BEAM_COUNT = 36;
const BEAMS = Array.from({ length: BEAM_COUNT }, (_, i) => i);

interface EmeraldBeamGridProps {
  variant?: "hero" | "preview" | "cta";
  className?: string;
}

export function EmeraldBeamGrid({
  variant = "hero",
  className,
}: EmeraldBeamGridProps) {
  const vignetteClass =
    variant === "hero"
      ? "bg-[radial-gradient(ellipse_65%_55%_at_50%_48%,rgb(0,0,0)_38%,rgba(0,0,0,0.6)_68%,transparent_100%)]"
      : variant === "cta"
        ? "bg-[radial-gradient(ellipse_65%_55%_at_50%_50%,rgb(0,0,0)_30%,rgba(0,0,0,0.65)_65%,transparent_100%)]"
        : "bg-[radial-gradient(ellipse_80%_70%_at_50%_50%,rgba(0,0,0,0.2)_30%,rgba(0,0,0,0.8)_100%)]";

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-0 overflow-hidden select-none",
        className
      )}
    >
      <div
        className={cn(
          "absolute inset-0 flex items-stretch justify-center gap-[34px]",
          variant === "hero" &&
            "[mask-image:radial-gradient(ellipse_65%_55%_at_50%_48%,transparent_20%,black_78%)]"
        )}
      >
        {BEAMS.map((index) => {
          const forwardDelay = (index / BEAM_COUNT) * 3;
          const reverseDelay = ((BEAM_COUNT - 1 - index) / BEAM_COUNT) * 3;

          return (
            <div key={index} className="relative h-full w-px shrink-0">
              <motion.div
                className="h-full w-px bg-linear-to-b from-emerald-400 via-emerald-400/20 to-emerald-400"
                animate={{ opacity: [0.12, 0.75, 0.12] }}
                transition={{
                  duration: 3,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: forwardDelay,
                }}
              />
              <motion.div
                className="absolute top-0 left-0 h-36 w-px bg-linear-to-b from-emerald-400 via-emerald-500 to-transparent"
                animate={{ opacity: [0.1, 0.95, 0.1], y: [0, 30, 0] }}
                transition={{
                  duration: 3,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: forwardDelay,
                }}
              />
              <motion.div
                className="absolute bottom-0 left-0 h-36 w-px bg-linear-to-t from-emerald-400 via-emerald-500 to-transparent"
                animate={{ opacity: [0.1, 0.95, 0.1], y: [0, -30, 0] }}
                transition={{
                  duration: 3,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: reverseDelay,
                }}
              />
            </div>
          );
        })}
      </div>
      <div className={cn("absolute inset-0", vignetteClass)} />
    </div>
  );
}
