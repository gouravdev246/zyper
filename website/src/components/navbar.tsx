"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { FramedSection } from "@/components/framed-section";
import { ZyperLogo } from "@/components/zyper-logo";
import { cn } from "cn";

const NAV_LINKS = [
  { label: "Product", href: "#product" },
  { label: "Solutions", href: "#solutions" },
  { label: "Ecosystem", href: "#integrations" },
  { label: "Pricing", href: "#pricing" },
];

const GITHUB_REPO_URL = "https://github.com/gouravdev246/zyper";

function GithubMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
    </svg>
  );
}

interface NavbarProps {
  onOpenDownload: () => void;
}

export function Navbar({ onOpenDownload }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <FramedSection as="header" innerClassName="h-[73px] flex items-center justify-between">
      <Link href="#" aria-label="Zyper home" className="shrink-0">
        <ZyperLogo />
      </Link>

      <nav
        aria-label="Primary navigation"
        className="hidden items-center gap-10 md:flex"
      >
        {NAV_LINKS.map((item) => (
          <a
            key={item.href}
            href={item.href}
            className="text-sm font-normal text-zinc-300 transition-colors duration-200 hover:text-white"
          >
            {item.label}
          </a>
        ))}
      </nav>

      <div className="hidden items-center gap-3 md:flex">
        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Zyper GitHub repository"
          className="inline-flex items-center gap-2 rounded-sm border border-zinc-800 bg-zinc-950 px-3.5 py-2.5 text-sm font-normal text-zinc-200 transition-colors duration-200 hover:border-zinc-700 hover:bg-zinc-900 hover:text-white"
        >
          <GithubMark className="size-4" />
          <span>GitHub</span>
        </a>

        <button
          type="button"
          onClick={onOpenDownload}
          className="group inline-flex cursor-pointer items-center rounded-sm bg-white px-5 py-2.5 text-sm font-medium text-zinc-800 transition-colors duration-200 hover:bg-zinc-200"
        >
          <span>Get Started</span>
          <span className="inline-flex max-w-0 overflow-hidden transition-all duration-300 ease-out group-hover:ml-1.5 group-hover:max-w-5">
            <ArrowUpRight className="size-4 -translate-x-1.5 translate-y-3 transition-transform duration-300 ease-out group-hover:translate-x-0 group-hover:translate-y-0" />
          </span>
        </button>
      </div>

      <button
        type="button"
        aria-label="Open menu"
        aria-expanded={mobileOpen}
        onClick={() => setMobileOpen(true)}
        className="inline-flex items-center justify-center rounded-md bg-zinc-900 p-2 text-zinc-200 transition-colors hover:bg-zinc-800 hover:text-white md:hidden"
      >
        <Menu className="size-5" />
      </button>

      <div
        className={cn(
          "fixed top-0 left-0 z-50 flex h-screen flex-col items-center justify-center gap-10 overflow-hidden bg-black/50 backdrop-blur-md transition-all duration-300 md:hidden",
          mobileOpen
            ? "pointer-events-auto w-full opacity-100"
            : "pointer-events-none w-0 opacity-0"
        )}
      >
        {NAV_LINKS.map((item) => (
          <a
            key={item.href}
            href={item.href}
            onClick={() => setMobileOpen(false)}
            className="text-lg font-normal text-zinc-200 transition-colors hover:text-white"
          >
            {item.label}
          </a>
        ))}

        <a
          href={GITHUB_REPO_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setMobileOpen(false)}
          className="inline-flex items-center gap-2 rounded-sm border border-zinc-800 bg-zinc-950 px-5 py-2.5 text-sm font-normal text-zinc-200 transition-colors hover:border-zinc-700 hover:text-white"
        >
          <GithubMark className="size-4" />
          <span>GitHub</span>
        </a>

        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onOpenDownload();
          }}
          className="rounded-sm bg-white px-6 py-2.5 text-sm font-medium text-zinc-800 transition-colors hover:bg-zinc-200"
        >
          Get Started
        </button>

        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setMobileOpen(false)}
          className="mt-2 inline-flex size-10 items-center justify-center rounded-md border border-zinc-800 bg-zinc-950 text-zinc-200 transition-colors hover:border-zinc-700 hover:text-white"
        >
          <X className="size-5" />
        </button>
      </div>
    </FramedSection>
  );
}
