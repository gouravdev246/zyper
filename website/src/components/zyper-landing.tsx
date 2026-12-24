"use client";

import { useState } from "react";
import { DownloadDialog } from "@/components/download-dialog";
import { Footer } from "@/components/footer";
import { Navbar } from "@/components/navbar";
import { CtaSection } from "@/components/sections/cta-section";
import { EcosystemSection } from "@/components/sections/ecosystem-section";
import { FaqSection } from "@/components/sections/faq-section";
import { HeroSection } from "@/components/sections/hero-section";
import { HowItWorksSection } from "@/components/sections/how-it-works-section";
import { PricingSection } from "@/components/sections/pricing-section";
import { StackMarqueeSection } from "@/components/sections/stack-marquee-section";
import { TestimonialsSection } from "@/components/sections/testimonials-section";
import { UseCasesSection } from "@/components/sections/use-cases-section";

export function ZyperLanding() {
  const [downloadOpen, setDownloadOpen] = useState(false);

  const openDownload = () => setDownloadOpen(true);

  return (
    <div className="min-h-screen bg-black text-zinc-50">
      <Navbar onOpenDownload={openDownload} />
      <main>
        <HeroSection onOpenDownload={openDownload} />
        <StackMarqueeSection />
        <HowItWorksSection />
        <UseCasesSection />
        <EcosystemSection onOpenDownload={openDownload} />
        <TestimonialsSection />
        <PricingSection onOpenDownload={openDownload} />
        <FaqSection />
        <CtaSection onOpenDownload={openDownload} />
      </main>
      <Footer />
      <DownloadDialog open={downloadOpen} onOpenChange={setDownloadOpen} />
    </div>
  );
}
