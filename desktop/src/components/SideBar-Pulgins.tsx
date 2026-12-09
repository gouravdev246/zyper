import { useState } from "react";
import {
  Folder,
  Lock,
  PanelLeft,
  Play,
  SlidersHorizontal,
  SquareTerminal,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

export type PluginStatus = "Ready" | "Active" | "Coming soon";

export interface PluginItem {
  id: string;
  name: string;
  description: string;
  status: PluginStatus;
  enabled: boolean;
  icon: LucideIcon;
  comingSoon?: boolean;
}

export interface SideBarPluginsProps {
  plugins?: PluginItem[];
  onTogglePlugin?: (plugin: PluginItem, enabled: boolean) => void;
  onOpenSettings?: () => void;
  version?: string;
  className?: string;
}

const DEFAULT_PLUGINS: PluginItem[] = [
  {
    id: "app-control",
    name: "App Control",
    status: "Ready",
    description: "Launch, focus, and quit Windows desktop apps.",
    enabled: true,
    icon: Play,
  },
  {
    id: "window-manager",
    name: "Window Manager",
    status: "Ready",
    description: "Snap, tile, and arrange windows across displays.",
    enabled: true,
    icon: PanelLeft,
  },
  {
    id: "file-operations",
    name: "File Operations",
    status: "Ready",
    description: "Move, rename, and organize local folders safely.",
    enabled: true,
    icon: Folder,
  },
  {
    id: "dev-environment",
    name: "Dev Environment",
    status: "Active",
    description: "Control VS Code, terminals, and Docker containers.",
    enabled: true,
    icon: SquareTerminal,
  },
  {
    id: "browser",
    name: "Browser",
    status: "Coming soon",
    description: "Deep DOM actions, tab groups, and form automation.",
    enabled: false,
    icon: Lock,
    comingSoon: true,
  },
];

export function PluginSideBar({
  plugins: controlledPlugins,
  onTogglePlugin,
  onOpenSettings,
  version = "v1.4.2",
  className,
}: SideBarPluginsProps) {
  const [internalPlugins, setInternalPlugins] =
    useState<PluginItem[]>(DEFAULT_PLUGINS);

  const plugins = controlledPlugins ?? internalPlugins;
  const availablePlugins = plugins.filter((plugin) => !plugin.comingSoon);
  const activeCount = availablePlugins.filter((plugin) => plugin.enabled).length;

  const handleToggle = (plugin: PluginItem, nextEnabled: boolean) => {
    if (plugin.comingSoon) return;

    if (!controlledPlugins) {
      setInternalPlugins((prev) =>
        prev.map((item) =>
          item.id === plugin.id ? { ...item, enabled: nextEnabled } : item,
        ),
      );
    }

    onTogglePlugin?.(plugin, nextEnabled);
  };

  return (
    <aside
      aria-label="Plugins"
      className={cn(
        "flex h-full w-full max-w-[300px] flex-col overflow-hidden rounded-2xl border border-border/80 bg-card text-card-foreground shadow-sm",
        className,
      )}
    >
      <div className="flex shrink-0 items-center justify-between border-b border-border/70 px-4 py-3">
        <div className="flex items-center gap-2">
          <Wrench
            aria-hidden="true"
            className="size-4 text-teal-600 dark:text-[#4ea899]"
          />
          <h2 className="text-sm font-semibold tracking-tight text-foreground">
            Plugins
          </h2>
        </div>

        <Button
          aria-label="Plugin settings"
          className="text-muted-foreground hover:text-foreground"
          onClick={onOpenSettings}
          size="icon-sm"
          type="button"
          variant="ghost"
        >
          <SlidersHorizontal className="size-4" />
        </Button>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {plugins.map((plugin) => {
          const Icon = plugin.icon;
          const isComingSoon = Boolean(plugin.comingSoon);

          return (
            <div
              key={plugin.id}
              className={cn(
                "rounded-xl border p-3.5 transition-colors",
                isComingSoon
                  ? "border-dashed border-border/70 bg-muted/20 opacity-75"
                  : "border-border/70 bg-muted/30 hover:border-border hover:bg-muted/45",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border/70 bg-background/60 text-muted-foreground">
                    <Icon aria-hidden="true" className="size-4" />
                  </div>

                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-semibold leading-tight text-foreground">
                      {plugin.name}
                    </h3>
                    <p
                      className={cn(
                        "mt-0.5 text-xs font-medium",
                        isComingSoon
                          ? "text-muted-foreground"
                          : "text-teal-600 dark:text-[#4ea899]",
                      )}
                    >
                      {plugin.status}
                    </p>
                  </div>
                </div>

                <Switch
                  aria-label={`Toggle ${plugin.name}`}
                  checked={plugin.enabled}
                  className="mt-0.5 data-checked:bg-teal-600 dark:data-checked:bg-[#469b8d]"
                  disabled={isComingSoon}
                  onCheckedChange={(checked) => handleToggle(plugin, checked)}
                />
              </div>

              <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
                {plugin.description}
              </p>
            </div>
          );
        })}
      </div>

      <div className="flex shrink-0 items-center justify-between border-t border-border/70 px-4 py-2.5 text-xs text-muted-foreground">
        <span>
          {activeCount} of {availablePlugins.length} active
        </span>
        <span className="tabular-nums">{version}</span>
      </div>
    </aside>
  );
}

export default PluginSideBar;
