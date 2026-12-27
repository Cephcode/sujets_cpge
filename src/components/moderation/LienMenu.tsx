"use client";
// Lien du menu de modération : la rubrique en cours est surlignée.
import Link from "next/link";
import { usePathname } from "next/navigation";

export function LienMenu({ href, children }: { href: string; children: React.ReactNode }) {
  const actif = usePathname() === href;
  return (
    <Link href={href} aria-current={actif ? "page" : undefined}
      className={`flex h-10 flex-none items-center gap-2.5 rounded-lg px-3 text-sm font-medium whitespace-nowrap hover:bg-white/10 ${actif ? "bg-white/15 text-white" : "text-texte-sur-fonce"}`}>
      {children}
    </Link>
  );
}
