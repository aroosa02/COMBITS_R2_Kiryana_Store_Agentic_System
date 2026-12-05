import React from "react";
import { KiryanaProvider } from "@/lib/kiryana-i18n";

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return <KiryanaProvider>{children}</KiryanaProvider>;
}

