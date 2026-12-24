import { cn } from "cn";

interface FramedSectionProps {
  id?: string;
  as?: "header" | "section" | "footer" | "div";
  children: React.ReactNode;
  className?: string;
  innerClassName?: string;
  showBottomBorder?: boolean;
  showCornerTriangles?: boolean;
}

function CornerTriangle({ className }: { className?: string }) {
  return (
    <svg
      width="10"
      height="9"
      viewBox="0 0 10 9"
      fill="none"
      aria-hidden="true"
      className={cn("pointer-events-none absolute -bottom-[5px] z-20 fill-zinc-700", className)}
    >
      <path d="M5 9L0 0H10L5 9Z" />
    </svg>
  );
}

export function FramedSection({
  id,
  as: Component = "section",
  children,
  className,
  innerClassName,
  showBottomBorder = true,
  showCornerTriangles = true,
}: FramedSectionProps) {
  return (
    <Component
      id={id}
      className={cn(
        "relative w-full overflow-x-clip",
        showBottomBorder && "border-b border-dashed border-zinc-800",
        className
      )}
    >
      <div
        className={cn(
          "relative mx-auto max-w-[1440px] border-x border-dashed border-zinc-800 px-4 md:px-16 lg:px-24 xl:px-32",
          innerClassName
        )}
      >
        {children}
        {showCornerTriangles && (
          <>
            <CornerTriangle className="-left-[5px]" />
            <CornerTriangle className="-right-[6px]" />
          </>
        )}
      </div>
    </Component>
  );
}
