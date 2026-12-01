import { NextResponse, type NextRequest } from "next/server";
import {
  isMaintenanceModeEnabled,
  shouldBypassMaintenance,
} from "@/lib/maintenanceMode";

export function proxy(request: NextRequest) {
  if (!isMaintenanceModeEnabled()) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  if (shouldBypassMaintenance(pathname)) {
    return NextResponse.next();
  }

  const maintenanceUrl = new URL("/maintenance", request.url);
  return NextResponse.redirect(maintenanceUrl, 307);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon\\.ico|icon\\.svg|icon-192\\.png|icon-512\\.png|apple-touch-icon.*\\.png|manifest\\.json|robots\\.txt|sitemap\\.xml|images/|video/).*)",
  ],
};
