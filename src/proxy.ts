import { NextResponse, type NextRequest } from "next/server";
import {
  isMaintenanceModeEnabled,
  shouldBypassMaintenance,
} from "@/lib/maintenanceMode";
import { getEffectiveMaintenanceState } from "@/lib/storeSettingsStorage";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (shouldBypassMaintenance(pathname)) {
    return NextResponse.next();
  }

  if (isMaintenanceModeEnabled()) {
    const maintenanceUrl = new URL("/maintenance", request.url);
    return NextResponse.redirect(maintenanceUrl, 307);
  }

  try {
    const state = await getEffectiveMaintenanceState();
    if (state.enabled) {
      const maintenanceUrl = new URL("/maintenance", request.url);
      return NextResponse.redirect(maintenanceUrl, 307);
    }
  } catch {
    // Fail open on transient store_settings read failure so storefront stays accessible
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|icon\\.svg|icon-192\\.png|icon-512\\.png|apple-touch-icon.*\\.png|manifest\\.json|robots\\.txt|sitemap\\.xml|images/|video/).*)",
  ],
};
