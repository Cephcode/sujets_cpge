// Proxy Next.js 16 (anciennement « middleware ») : s'exécute avant chaque page
// pour garder la session Supabase à jour.
import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    // Tout sauf : fichiers statiques de Next.js, images, favicon, et la route du
    // cron (appelée par Vercel, sans session).
    "/((?!_next/static|_next/image|favicon.ico|api/maintien|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|pdf)$).*)",
  ],
};
