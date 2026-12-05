import React from "react";
import { KiryanaProvider } from "@/lib/kiryana-i18n";

export default function OwnerRouteLayout({ children }: { children: React.ReactNode }) {
  return <KiryanaProvider>{children}</KiryanaProvider>;
}
