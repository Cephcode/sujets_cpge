"use client";
// Partage du lien d'un document : partage natif du téléphone (WhatsApp, etc.),
// sinon copie du lien.
import { useState } from "react";

export function BoutonPartager({ titre }: { titre: string }) {
  const [copie, setCopie] = useState(false);
  async function partager() {
    const url = location.href;
    if (navigator.share) {
      try { await navigator.share({ title: titre, url }); } catch { /* partage annulé */ }
      return;
    }
    await navigator.clipboard?.writeText(url);
    setCopie(true);
    setTimeout(() => setCopie(false), 2000);
  }
  return (
    <button type="button" onClick={partager} aria-label="Partager le lien"
      className="flex h-11 min-w-11 items-center justify-center gap-2 px-2 text-sm text-white">
      {copie ? "Lien copié" : (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M5 13v7h14v-7" /></svg>
      )}
    </button>
  );
}
