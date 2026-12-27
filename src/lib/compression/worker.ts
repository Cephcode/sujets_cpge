// Web Worker de compression : tout le travail lourd se fait ici, l'écran reste fluide.
// Messages reçus :
//   { type: "page", image: ImageBitmap, largeur, hauteur, source: "photo" | "scan" }
//       → nettoie et encode une page, la garde en mémoire, répond { type: "page-ok" } ;
//   { type: "terminer" } → assemble les pages en PDF, répond { type: "pdf", octets, apercu } ;
//   { type: "texte", octets } → optimise un PDF avec du texte, répond { type: "pdf", octets }.
import { A4, PPP_SCAN, assemblerPdf, couleurUtile, encoderJpeg, nettoyerPage, optimiserPdfTexte } from "./traitements";

type Page = { jpeg: Uint8Array; largeur: number; hauteur: number };
let pages: Page[] = [];
let apercu: Blob | null = null;

async function traiterPage(image: ImageBitmap, largeurPt: number, hauteurPt: number) {
  // Taille cible : 150 ppp sur le format de la page (A4 pour une photo).
  const hauteurPx = Math.min(image.height, Math.round((hauteurPt / 72) * PPP_SCAN));
  const largeurPx = Math.round((image.width * hauteurPx) / image.height);
  const canvas = new OffscreenCanvas(largeurPx, hauteurPx);
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, largeurPx, hauteurPx);
  image.close();
  const pixels = ctx.getImageData(0, 0, largeurPx, hauteurPx).data;

  const couleur = couleurUtile(pixels);
  const rgba = couleur ? pixels : nettoyerPage(pixels, largeurPx, hauteurPx);
  const jpeg = await encoderJpeg(rgba, largeurPx, hauteurPx, !couleur);
  pages.push({ jpeg, largeur: largeurPt, hauteur: hauteurPt });

  if (!apercu) {
    // Vignette de la 1re page (300 px de large, WebP) pour la fiche du document.
    if (!couleur) ctx.putImageData(new ImageData(new Uint8ClampedArray(rgba), largeurPx, hauteurPx), 0, 0);
    const v = new OffscreenCanvas(300, Math.round((300 * hauteurPx) / largeurPx));
    v.getContext("2d")!.drawImage(canvas, 0, 0, v.width, v.height);
    apercu = await v.convertToBlob({ type: "image/webp", quality: 0.6 });
  }
}

self.onmessage = async (e: MessageEvent) => {
  const m = e.data;
  try {
    if (m.type === "page") {
      let { largeur, hauteur } = m;
      if (m.source === "photo") {
        // Photo : page A4, dans le sens de la photo.
        const paysage = m.image.width > m.image.height;
        largeur = paysage ? A4.hauteur : A4.largeur;
        hauteur = paysage ? A4.largeur : A4.hauteur;
      }
      await traiterPage(m.image, largeur, hauteur);
      self.postMessage({ type: "page-ok" });
    } else if (m.type === "terminer") {
      const octets = await assemblerPdf(pages);
      self.postMessage({ type: "pdf", octets, apercu }, { transfer: [octets.buffer] });
      pages = [];
      apercu = null;
    } else if (m.type === "texte") {
      const octets = await optimiserPdfTexte(new Uint8Array(m.octets));
      self.postMessage({ type: "pdf", octets }, { transfer: [octets.buffer] });
    }
  } catch (erreur) {
    self.postMessage({ type: "erreur", message: erreur instanceof Error ? erreur.message : String(erreur) });
  }
};
