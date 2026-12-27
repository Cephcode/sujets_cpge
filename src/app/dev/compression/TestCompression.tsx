"use client";
// Lance la vraie compression (Web Worker, PDF.js, MozJPEG) sur des fichiers de
// test-docs/ et renvoie le PDF, la vignette et un résumé JSON sur le disque.
import { useEffect, useState } from "react";

export function TestCompression() {
  const [journal, setJournal] = useState<string[]>([]);
  useEffect(() => {
    const noms = (new URLSearchParams(location.search).get("f") ?? "").split(",").filter(Boolean);
    const ecrire = (l: string) => setJournal((j) => [...j, l]);
    (async () => {
      const t0 = performance.now();
      const fichiers = await Promise.all(noms.map(async (n) => {
        const r = await fetch(`/dev/test-docs?f=${encodeURIComponent(n)}`);
        const type = n.toLowerCase().endsWith(".pdf") ? "application/pdf" : n.toLowerCase().endsWith(".png") ? "image/png" : "image/jpeg";
        return new File([await r.blob()], n, { type });
      }));
      const { compresser } = await import("@/lib/compression");
      const res = await compresser(fichiers, (p) => ecrire(`${p.etape} ${p.fait}/${p.total}`));
      const base = noms[0].replace(/[^A-Za-z0-9]+/g, "-").slice(0, 30);
      await fetch(`/dev/test-docs?nom=navigateur-${base}.pdf`, { method: "POST", body: res.fichier });
      if (res.apercu) await fetch(`/dev/test-docs?nom=navigateur-${base}-apercu.webp`, { method: "POST", body: res.apercu });
      const resume = { fichiers: noms, mode: res.mode, pages: res.pages, poidsAvant: res.poidsAvant,
        poidsApres: res.poidsApres, original: res.original, apercu: res.apercu?.size ?? 0,
        ms: Math.round(performance.now() - t0) };
      await fetch(`/dev/test-docs?nom=navigateur-${base}.json`, { method: "POST", body: JSON.stringify(resume) });
      ecrire(JSON.stringify(resume));
    })().catch(async (e) => {
      ecrire(`ERREUR ${e?.message ?? e}`);
      const base = (noms[0] ?? "x").replace(/[^A-Za-z0-9]+/g, "-").slice(0, 30);
      await fetch(`/dev/test-docs?nom=navigateur-${base}.json`, { method: "POST", body: JSON.stringify({ erreur: String(e?.message ?? e) }) });
    });
  }, []);
  return <pre id="journal" className="p-4 text-sm">{journal.join("\n")}</pre>;
}
