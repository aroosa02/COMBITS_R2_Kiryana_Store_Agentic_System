import React from "react";
import { KiryanaProvider } from "@/lib/kiryana-i18n";

export default function OrderRouteLayout({ children }: { children: React.ReactNode }) {
  return <KiryanaProvider>{children}</KiryanaProvider>;
}

