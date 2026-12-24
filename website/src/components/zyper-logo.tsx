import Image from "next/image";
import { cn } from "cn";

interface ZyperLogoProps {
  className?: string;
}

export function ZyperLogo({ className }: ZyperLogoProps) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="relative flex size-7 items-center justify-center overflow-hidden rounded-md border border-zinc-800 bg-zinc-950 p-1">
        <Image
          src="/logo.png"
          alt="Zyper mark"
          width={24}
          height={24}
          className="size-full object-contain"
          priority
        />
      </span>
      <span className="font-heading text-xl font-semibold tracking-tight text-zinc-50">
        zyper
      </span>
    </span>
  );
}
