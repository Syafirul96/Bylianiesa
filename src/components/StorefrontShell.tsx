"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { SmoothScrollProvider } from "./SmoothScrollProvider";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { CartDrawer } from "./CartDrawer";
import { MobileBottomNav } from "./MobileBottomNav";

export function StorefrontShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname?.startsWith("/admin") ?? false;
  const isMaintenanceRoute = pathname === "/maintenance";

  if (isAdminRoute || isMaintenanceRoute) {
    return <>{children}</>;
  }

  return (
    <SmoothScrollProvider>
      <SiteHeader />
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
      <MobileBottomNav />
      <CartDrawer />
    </SmoothScrollProvider>
  );
}
