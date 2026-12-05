import React from "react";
import { KiryanaProvider } from "@/lib/kiryana-i18n";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return <KiryanaProvider>{children}</KiryanaProvider>;
}
