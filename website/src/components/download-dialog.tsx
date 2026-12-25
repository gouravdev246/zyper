"use client";

import { useState } from "react";
import { Check, Copy, Download, Terminal } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface DownloadDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SOURCE_COMMANDS = `git clone https://github.com/gouravdev246/zyper.git
cd zyper/backend && npm install --legacy-peer-deps && npm run dev
cd ../desktop && python -m venv wakeword-sidecar\\.venv
.\\wakeword-sidecar\\.venv\\Scripts\\pip.exe install -r wakeword-sidecar\\requirements.txt
npm install && npm run build && npm start`;

export function DownloadDialog({ open, onOpenChange }: DownloadDialogProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(SOURCE_COMMANDS);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="border border-zinc-800 bg-zinc-950 p-6 text-zinc-50 sm:max-w-lg">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Badge
              variant="secondary"
              className="border border-emerald-400/30 bg-emerald-400/10 text-emerald-400"
            >
              Windows 10 / 11 x64
            </Badge>
            <Badge variant="outline" className="border-zinc-800 text-zinc-400">
              MIT License
            </Badge>
          </div>
          <DialogTitle className="mt-2 font-heading text-2xl font-medium text-white">
            Get Zyper for Windows
          </DialogTitle>
          <DialogDescription className="text-zinc-400">
            Standalone installer bundles the Electron desktop UI, Express agent
            backend, and <code className="font-mono text-zinc-200">zyper-listener.exe</code>{" "}
            with zero Node.js or Python prerequisites.
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="installer" className="mt-2">
          <TabsList className="grid w-full grid-cols-2 border border-zinc-800 bg-black p-1">
            <TabsTrigger value="installer" className="text-xs sm:text-sm">
              <Download data-icon="inline-start" />
              Windows Installer
            </TabsTrigger>
            <TabsTrigger value="source" className="text-xs sm:text-sm">
              <Terminal data-icon="inline-start" />
              Run From Source
            </TabsTrigger>
          </TabsList>

          <TabsContent value="installer" className="mt-4 flex flex-col gap-3">
            <div className="flex flex-col gap-3 rounded-lg border border-dashed border-zinc-800 bg-black p-4">
              <div>
                <p className="text-sm font-medium text-white">
                  Zyper v1.0.0 for Windows x64
                </p>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Includes Windows SAPI &ldquo;Hyy Zypee&rdquo;, Silero VAD,
                  Win32 UIA, and Chrome CDP.
                </p>
              </div>

              <div className="flex flex-col gap-2.5 pt-1">
                <div className="flex items-center justify-between gap-4 rounded-md border border-zinc-800 bg-zinc-950 px-3.5 py-2.5">
                  <div>
                    <p className="text-xs font-medium text-zinc-100">
                      Zyper Setup 1.0.0.exe
                    </p>
                    <p className="font-mono text-[11px] text-zinc-500">
                      NSIS Installer · 185 MB
                    </p>
                  </div>
                  <Button
                    size="sm"
                    nativeButton={false}
                    className="shrink-0 rounded-sm bg-white text-zinc-900 hover:bg-zinc-200"
                    render={
                      <a
                        href="https://github.com/gouravdev246/zyper/releases/download/v1.0.0/Zyper.Setup.1.0.0.exe"
                        download="Zyper.Setup.1.0.0.exe"
                      />
                    }
                  >
                    <Download data-icon="inline-start" />
                    Download .exe
                  </Button>
                </div>

                <div className="flex items-center justify-between gap-4 rounded-md border border-zinc-800 bg-zinc-950 px-3.5 py-2.5">
                  <div>
                    <p className="text-xs font-medium text-zinc-100">
                      Zyper 1.0.0.msi
                    </p>
                    <p className="font-mono text-[11px] text-zinc-500">
                      MSI Package · 189 MB
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    nativeButton={false}
                    className="shrink-0 rounded-sm border-zinc-800 bg-black text-zinc-100 hover:border-zinc-700 hover:bg-zinc-900"
                    render={
                      <a
                        href="https://github.com/gouravdev246/zyper/releases/download/v1.0.0/Zyper.1.0.0.msi"
                        download="Zyper.1.0.0.msi"
                      />
                    }
                  >
                    <Download data-icon="inline-start" />
                    Download .msi
                  </Button>
                </div>
              </div>
            </div>
            <p className="text-xs text-zinc-500">
              Press <kbd className="rounded border border-zinc-800 bg-zinc-900 px-1.5 py-0.5 font-mono text-zinc-300">Ctrl + Shift + Z</kbd>{" "}
              or say <span className="text-zinc-300">&ldquo;Hyy Zypee&rdquo;</span> anytime after launch.
            </p>
          </TabsContent>

          <TabsContent value="source" className="mt-4 flex flex-col gap-3">
            <div className="relative rounded-lg border border-zinc-800 bg-black p-4">
              <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-zinc-300">
                {SOURCE_COMMANDS}
              </pre>
              <Button
                variant="outline"
                size="xs"
                className="mt-3 border-zinc-800 bg-zinc-950 text-zinc-200 hover:bg-zinc-900"
                onClick={handleCopy}
              >
                {copied ? (
                  <>
                    <Check data-icon="inline-start" className="text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy data-icon="inline-start" />
                    Copy PowerShell Steps
                  </>
                )}
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
