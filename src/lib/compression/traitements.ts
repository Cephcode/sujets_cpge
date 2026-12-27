// Calculs de compression, sans DOM : utilisables dans le Web Worker.
// Paramètres issus du banc d'essai (scripts/banc-compression.mjs, étape 7).
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFRef } from "@cantoo/pdf-lib";
import { encode as encoderMozJpeg } from "@jsquash/jpeg";

export const PPP_SCAN = 150; // résolution des pages scannées ou photographiées
export const QUALITE_GRIS = 50; // MozJPEG, pages en niveaux de gris
export const QUALITE_COULEUR = 60; // MozJPEG, pages où la couleur est utile
export const A4 = { largeur: 595.28, hauteur: 841.89 }; // en points PDF

// ------------------------------------------------------------ Images
// Couleur utile ? Écart moyen entre les canaux, mesuré sur une image réduite.
export function couleurUtile(rgba: Uint8ClampedArray): boolean {
  let rg = 0, gb = 0, rb = 0, n = 0;
  for (let i = 0; i < rgba.length; i += 4 * 16) {
    const r = rgba[i], g = rgba[i + 1], b = rgba[i + 2];
    rg += r - g; gb += g - b; rb += r - b; n++;
  }
  return Math.max(Math.abs(rg), Math.abs(gb), Math.abs(rb)) / n > 12;
}

function versGris(rgba: Uint8ClampedArray): Uint8Array {
  const gris = new Uint8Array(rgba.length / 4);
  for (let i = 0, j = 0; j < gris.length; i += 4, j++)
    gris[j] = (rgba[i] * 299 + rgba[i + 1] * 587 + rgba[i + 2] * 114) / 1000;
  return gris;
}

// Fond de la page estimé par un fort flou, calculé sur une image réduite (×1/8)
// pour aller vite sur un téléphone modeste : 3 passes de flou en boîte ≈ gaussien.
function estimerFond(gris: Uint8Array, l: number, h: number) {
  const f = 8, bl = Math.ceil(l / f), bh = Math.ceil(h / f);
  const petit = new Float32Array(bl * bh);
  const compte = new Float32Array(bl * bh);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < l; x++) {
      const k = ((y / f) | 0) * bl + ((x / f) | 0);
      petit[k] += gris[y * l + x]; compte[k]++;
    }
  for (let k = 0; k < petit.length; k++) petit[k] /= compte[k];
  const r = Math.max(2, Math.round(bh / 60));
  const tmp = new Float32Array(petit.length);
  for (let passe = 0; passe < 3; passe++) {
    for (let y = 0; y < bh; y++) // horizontal
      for (let x = 0; x < bl; x++) {
        let s = 0, n = 0;
        for (let d = -r; d <= r; d++) { const xx = x + d; if (xx >= 0 && xx < bl) { s += petit[y * bl + xx]; n++; } }
        tmp[y * bl + x] = s / n;
      }
    for (let y = 0; y < bh; y++) // vertical
      for (let x = 0; x < bl; x++) {
        let s = 0, n = 0;
        for (let d = -r; d <= r; d++) { const yy = y + d; if (yy >= 0 && yy < bh) { s += tmp[yy * bl + x]; n++; } }
        petit[y * bl + x] = s / n;
      }
  }
  // Lecture bilinéaire du fond réduit à la taille d'origine.
  return (x: number, y: number) => {
    const fx = Math.min(bl - 1.001, Math.max(0, x / f - 0.5)), fy = Math.min(bh - 1.001, Math.max(0, y / f - 0.5));
    const x0 = fx | 0, y0 = fy | 0, dx = fx - x0, dy = fy - y0;
    const a = petit[y0 * bl + x0], b = petit[y0 * bl + x0 + 1];
    const c = petit[(y0 + 1) * bl + x0], d = petit[(y0 + 1) * bl + x0 + 1];
    return a * (1 - dx) * (1 - dy) + b * dx * (1 - dy) + c * (1 - dx) * dy + d * dx * dy;
  };
}

// Correction d'éclairage adaptative + contraste adapté à l'image (banc d'essai,
// variante E/F) : le papier devient blanc partout, l'encre la plus foncée noire.
export function nettoyerPage(rgba: Uint8ClampedArray, l: number, h: number): Uint8ClampedArray {
  const gris = versGris(rgba);
  const fond = estimerFond(gris, l, h);
  const divise = new Uint8Array(gris.length);
  const histo = new Uint32Array(256);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < l; x++) {
      const i = y * l + x;
      const v = Math.min(255, Math.round((gris[i] / Math.max(1, fond(x, y))) * 255));
      divise[i] = v; histo[v]++;
    }
  let cumul = 0, noir = 0;
  while (noir < 250 && (cumul += histo[noir]) < gris.length * 0.01) noir++;
  noir = Math.min(noir, 200);
  const echelle = 255 / (250 - noir);
  const sortie = new Uint8ClampedArray(rgba.length);
  for (let i = 0, j = 0; j < divise.length; i += 4, j++) {
    const v = (divise[j] - noir) * echelle; // Uint8ClampedArray borne entre 0 et 255
    sortie[i] = sortie[i + 1] = sortie[i + 2] = v;
    sortie[i + 3] = 255;
  }
  return sortie;
}

export async function encoderJpeg(rgba: Uint8ClampedArray, l: number, h: number, gris: boolean): Promise<Uint8Array> {
  const image = new ImageData(new Uint8ClampedArray(rgba), l, h);
  const tampon = await encoderMozJpeg(image, {
    quality: gris ? QUALITE_GRIS : QUALITE_COULEUR,
    color_space: gris ? 1 : 3, // 1 = niveaux de gris (un seul canal), 3 = YCbCr
    progressive: false, // JPEG « baseline » : lu par toutes les visionneuses PDF
  });
  return new Uint8Array(tampon);
}

export async function assemblerPdf(pages: { jpeg: Uint8Array; largeur: number; hauteur: number }[]) {
  const doc = await PDFDocument.create();
  for (const p of pages) {
    const image = await doc.embedJpg(p.jpeg);
    doc.addPage([p.largeur, p.hauteur]).drawImage(image, { x: 0, y: 0, width: p.largeur, height: p.hauteur });
  }
  return doc.save({ useObjectStreams: true });
}

// ------------------------------------------------------------ PDF avec du texte
// Le texte reste du texte : flux identiques en double supprimés (polices recopiées
// par chaque figure), flux non compressés compressés, objets regroupés.
async function empreinte(dict: PDFDict, contenu: Uint8Array): Promise<string> {
  const entete = new TextEncoder().encode(dict.toString());
  const tout = new Uint8Array(entete.length + contenu.length);
  tout.set(entete); tout.set(contenu, entete.length);
  const h = new Uint8Array(await crypto.subtle.digest("SHA-1", tout));
  return Array.from(h, (o) => o.toString(16).padStart(2, "0")).join("");
}
async function deflate(octets: Uint8Array): Promise<Uint8Array> {
  // CompressionStream("deflate") = format zlib, celui du filtre PDF FlateDecode.
  const flux = new Blob([octets as BlobPart]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(flux).arrayBuffer());
}
function remplacerReferences(obj: unknown, remap: Map<string, PDFRef>) {
  if (obj instanceof PDFDict) {
    for (const [cle, val] of obj.entries()) {
      if (val instanceof PDFRef && remap.has(val.toString())) obj.set(cle, remap.get(val.toString())!);
      else remplacerReferences(val, remap);
    }
  } else if (obj instanceof PDFArray) {
    for (let i = 0; i < obj.size(); i++) {
      const val = obj.get(i);
      if (val instanceof PDFRef && remap.has(val.toString())) obj.set(i, remap.get(val.toString())!);
      else remplacerReferences(val, remap);
    }
  } else if (obj instanceof PDFRawStream) {
    remplacerReferences(obj.dict, remap);
  }
}
export async function optimiserPdfTexte(octets: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(octets, { updateMetadata: false });
  const vus = new Map<string, PDFRef>(), remap = new Map<string, PDFRef>();
  for (const [ref, o] of doc.context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream)) continue;
    const h = await empreinte(o.dict, o.getContents());
    if (vus.has(h)) remap.set(ref.toString(), vus.get(h)!); else vus.set(h, ref);
  }
  if (remap.size) {
    for (const [, o] of doc.context.enumerateIndirectObjects()) remplacerReferences(o, remap);
    for (const [ref, o] of doc.context.enumerateIndirectObjects())
      if (remap.has(ref.toString()) && o instanceof PDFRawStream) doc.context.delete(ref);
  }
  for (const [ref, o] of doc.context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream) || o.dict.get(PDFName.of("Filter"))) continue;
    const contenu = o.getContents();
    if (contenu.length <= 64) continue;
    const comprime = await deflate(contenu);
    if (comprime.length < contenu.length) {
      o.dict.set(PDFName.of("Filter"), PDFName.of("FlateDecode"));
      doc.context.assign(ref, PDFRawStream.of(o.dict, comprime));
    }
  }
  return doc.save({ useObjectStreams: true });
}
