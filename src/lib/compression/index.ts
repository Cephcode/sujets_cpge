// Compression des documents dans le navigateur, avant l'envoi (page Publier).
// À importer dynamiquement : `const { compresser } = await import("@/lib/compression")`,
// pour que ce code (et PDF.js) ne soit téléchargé que sur la page Publier.
//
// Règles (cahier des charges, section 7) :
//   - un PDF avec du vrai texte n'est jamais transformé en images ;
//   - scans et photos : 150 ppp, niveaux de gris si la couleur n'apporte rien,
//     éclairage corrigé, MozJPEG, puis un seul PDF ;
//   - on garde toujours le plus léger (l'original s'il n'y a rien à gagner).
import type { PDFDocumentProxy } from "pdfjs-dist";
import { PPP_SCAN } from "./traitements";

export type Mode = "texte" | "scan" | "photos";
export type Progression = { etape: string; fait: number; total: number };
export type Resultat = {
  fichier: Blob; // PDF à envoyer
  pages: number;
  poidsAvant: number;
  poidsApres: number;
  mode: Mode;
  original: boolean; // true : l'original était déjà le plus léger
  apercu: Blob | null; // vignette WebP de la 1re page
};

const TYPES_IMAGES = ["image/jpeg", "image/png", "image/webp"];

export class ErreurCompression extends Error {
  name = "ErreurCompression";
}

function nouveauWorker() {
  return new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
}

// Échange de messages avec le worker de compression.
function appeler(worker: Worker, message: unknown, transfert: Transferable[] = []) {
  return new Promise<{ octets?: Uint8Array; apercu?: Blob | null }>((resoudre, rejeter) => {
    worker.onmessage = (e) => {
      if (e.data.type === "erreur") rejeter(new ErreurCompression(e.data.message));
      else resoudre(e.data);
    };
    worker.onerror = (e) => rejeter(new ErreurCompression(e.message || "Erreur du module de compression"));
    worker.postMessage(message, transfert);
  });
}

let pdfjsPret: Promise<typeof import("pdfjs-dist")> | null = null;
function chargerPdfjs() {
  pdfjsPret ??= import("pdfjs-dist").then((pdfjs) => {
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(
      new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url),
      { type: "module" },
    );
    return pdfjs;
  });
  return pdfjsPret;
}

// Du vrai texte sur les premières pages ? (sinon : scan ou photos dans un PDF)
async function contientDuTexte(doc: PDFDocumentProxy): Promise<boolean> {
  const n = Math.min(3, doc.numPages);
  let caracteres = 0;
  for (let i = 1; i <= n; i++) {
    const contenu = await (await doc.getPage(i)).getTextContent();
    for (const item of contenu.items) if ("str" in item) caracteres += item.str.replace(/\s/g, "").length;
  }
  return caracteres > 300 * n;
}

async function vignettePdf(doc: PDFDocumentProxy): Promise<Blob | null> {
  const page = await doc.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: 300 / base.width });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  await page.render({ canvas, viewport }).promise;
  return new Promise((r) => canvas.toBlob(r, "image/webp", 0.6));
}

export async function compresser(fichiers: File[], surProgression?: (p: Progression) => void): Promise<Resultat> {
  if (!fichiers.length) throw new ErreurCompression("Aucun fichier choisi.");
  const poidsAvant = fichiers.reduce((s, f) => s + f.size, 0);
  const estPdf = (f: File) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");

  if (fichiers.some(estPdf) && fichiers.length > 1)
    throw new ErreurCompression("Envoyez un seul PDF, ou bien plusieurs photos.");
  if (fichiers.some((f) => !estPdf(f) && !TYPES_IMAGES.includes(f.type)))
    throw new ErreurCompression("Formats acceptés : PDF, JPG, PNG ou WebP. Pour un document Word, exportez-le d'abord en PDF.");

  const worker = nouveauWorker();
  try {
    // ---------------------------------------------------------- Photos
    if (!estPdf(fichiers[0])) {
      for (let i = 0; i < fichiers.length; i++) {
        surProgression?.({ etape: "Compression des photos", fait: i, total: fichiers.length });
        const image = await createImageBitmap(fichiers[i], { imageOrientation: "from-image" });
        await appeler(worker, { type: "page", image, source: "photo" }, [image]);
      }
      surProgression?.({ etape: "Assemblage du PDF", fait: fichiers.length, total: fichiers.length });
      const { octets, apercu } = await appeler(worker, { type: "terminer" });
      return { fichier: new Blob([octets as BlobPart], { type: "application/pdf" }), pages: fichiers.length,
        poidsAvant, poidsApres: octets!.length, mode: "photos", original: false, apercu: apercu ?? null };
    }

    // ---------------------------------------------------------- PDF
    const octetsOriginaux = new Uint8Array(await fichiers[0].arrayBuffer());
    surProgression?.({ etape: "Lecture du PDF", fait: 0, total: 1 });
    const pdfjs = await chargerPdfjs();
    // PDF.js reçoit une copie : il s'approprie le tampon qu'on lui donne.
    const chargement = pdfjs.getDocument({ data: octetsOriginaux.slice() });
    const doc = await chargement.promise;
    const pages = doc.numPages;
    let resultat: { octets?: Uint8Array; apercu?: Blob | null };
    let mode: Mode;

    if (await contientDuTexte(doc)) {
      mode = "texte";
      surProgression?.({ etape: "Optimisation du PDF (le texte est conservé)", fait: 0, total: 1 });
      const copie = octetsOriginaux.slice();
      resultat = await appeler(worker, { type: "texte", octets: copie.buffer }, [copie.buffer]);
      resultat.apercu = await vignettePdf(doc);
    } else {
      mode = "scan";
      for (let i = 1; i <= pages; i++) {
        surProgression?.({ etape: "Compression des pages", fait: i - 1, total: pages });
        const page = await doc.getPage(i);
        const taille = page.getViewport({ scale: 1 }); // en points
        const viewport = page.getViewport({ scale: PPP_SCAN / 72 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvas, viewport }).promise;
        const image = await createImageBitmap(canvas);
        page.cleanup();
        await appeler(worker, { type: "page", image, largeur: taille.width, hauteur: taille.height, source: "scan" }, [image]);
      }
      surProgression?.({ etape: "Assemblage du PDF", fait: pages, total: pages });
      resultat = await appeler(worker, { type: "terminer" });
    }
    await chargement.destroy(); // libère le document (le worker de PDF.js est gardé)

    // On garde toujours le plus léger.
    const gagne = resultat.octets!.length < octetsOriginaux.length;
    const final = gagne ? resultat.octets! : octetsOriginaux;
    return { fichier: new Blob([final as BlobPart], { type: "application/pdf" }), pages, poidsAvant,
      poidsApres: final.length, mode, original: !gagne, apercu: resultat.apercu ?? null };
  } finally {
    worker.terminate();
  }
}
