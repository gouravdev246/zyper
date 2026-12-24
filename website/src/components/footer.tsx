"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { FramedSection } from "@/components/framed-section";
import { ZyperLogo } from "@/components/zyper-logo";

const FOOTER_COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Voice Wake", href: "#product" },
      { label: "Workspaces", href: "#solutions" },
      { label: "Win32 & Vision", href: "#solutions" },
      { label: "Chrome CDP", href: "#integrations" },
      { label: "Pricing", href: "#pricing" },
    ],
  },
  {
    title: "Resources",
    links: [
      { label: "Architecture", href: "#product" },
      { label: "Sidecar Setup", href: "#faqs" },
      { label: "Installer Guide", href: "#cta" },
      { label: "Env Reference", href: "#faqs" },
    ],
  },
  {
    title: "Project",
    links: [
      { label: "MIT License", href: "#pricing" },
      { label: "Testimonials", href: "#testimonials" },
      { label: "FAQs", href: "#faqs" },
    ],
  },
];

export function Footer() {
  return (
    <FramedSection
      id="footer"
      as="footer"
      showBottomBorder={false}
      showCornerTriangles={false}
      innerClassName="relative overflow-hidden px-0 md:px-0 lg:px-0 xl:px-0"
    >
      {/* Decorative giant dashed-outline Zyper watermark matching Relay's footer-watermark.svg */}
      <svg
        viewBox="0 0 640 210"
        fill="none"
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-8 z-0 h-[160px] w-[420px] opacity-35 md:h-[209px] md:w-[640px]"
      >
        <text
          x="320"
          y="165"
          textAnchor="middle"
          fill="none"
          stroke="#27272A"
          strokeWidth="1.5"
          strokeDasharray="6 5"
          fontSize="176"
          fontWeight="600"
          letterSpacing="-6"
          className="font-heading"
        >
          zyper
        </text>
      </svg>

      <div className="relative z-10 flex flex-col justify-between gap-12 px-4 pt-16 pb-16 md:px-16 md:pt-20 md:pb-20 lg:flex-row lg:gap-16 lg:px-24 xl:px-32">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ type: "spring", stiffness: 240, damping: 30 }}
          className="max-w-xs"
        >
          <Link href="#" aria-label="Zyper home">
            <ZyperLogo />
          </Link>
          <p className="mt-5 text-sm leading-relaxed text-zinc-400">
            Always-on Windows desktop &amp; voice AI agent. Say &ldquo;Hyy
            Zypee&rdquo; to launch apps, arrange workspaces, and automate
            Chrome.
          </p>
        </motion.div>

        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:gap-14 lg:gap-20">
          {FOOTER_COLUMNS.map((col, idx) => (
            <motion.div
              key={col.title}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{
                type: "spring",
                stiffness: 240,
                damping: 30,
                delay: idx * 0.06,
              }}
            >
              <h3 className="text-sm font-normal text-zinc-50">{col.title}</h3>
              <ul className="mt-4 flex flex-col gap-3">
                {col.links.map((link) => (
                  <li key={link.label}>
                    <a
                      href={link.href}
                      className="text-sm text-zinc-400 transition-colors hover:text-zinc-100"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </motion.div>
          ))}
        </div>
      </div>

      <div className="relative z-10 flex flex-col items-center justify-between gap-4 border-t border-dashed border-zinc-800 px-4 py-5 text-xs text-zinc-500 sm:flex-row md:px-16 lg:px-24 xl:px-32">
        <p>Copyright 2026 &copy; Zyper · MIT License. All Rights Reserved.</p>
        <div className="flex items-center gap-6">
          <a href="#faqs" className="transition-colors hover:text-zinc-200">
            Privacy Policy
          </a>
          <a href="#pricing" className="transition-colors hover:text-zinc-200">
            Terms of Service
          </a>
          <a href="#product" className="transition-colors hover:text-zinc-200">
            Security
          </a>
        </div>
      </div>
    </FramedSection>
  );
}
