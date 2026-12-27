// Banc d'essai de la compression (phase 2, étape 7), hors du site.
// Reproduit les traitements prévus pour la page Publier, sur les fichiers de
// test-docs/, et produit dans test-docs/resultats/ (ignoré par Git) :
//   - les PDF compressés de chaque variante ;
//   - des agrandissements côte à côte de la page 1 (comparaison-*.png) ;
//   - un rapport (rapport.md).
// Correspondances avec le navigateur :
//   - rendu des pages : pdftoppm ici, PDF.js (canvas) dans le navigateur ;
//   - encodeur « navigateur » : libjpeg-turbo (celui du canvas de Chrome) ;
//   - encodeur « MozJPEG » : celui de @jsquash/jpeg ;
//   - compression Flate : zlib ici, CompressionStream dans le navigateur.
// Lancement : node scripts/banc-compression.mjs [filtre sur le nom de fichier]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { join, extname, basename } from "node:path";
import { deflateSync } from "node:zlib";
import { tmpdir } from "node:os";
import sharp from "sharp";
import { PDFDocument, PDFRawStream, PDFName, PDFDict, PDFArray, PDFRef } from "@cantoo/pdf-lib";
import { createHash } from "node:crypto";

const DOSSIER = "test-docs";
const SORTIE = join(DOSSIER, "resultats");
const TEMP = join(tmpdir(), `banc-${process.pid}`);
mkdirSync(SORTIE, { recursive: true });
mkdirSync(TEMP, { recursive: true });

const ko = (n) => `${(n / 1024).toFixed(0)} Ko`;
const mo = (n) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(2)} Mo` : ko(n));

// ------------------------------------------------------------ Détection
function nbPages(fichier) {
  return Number(execFileSync("pdfinfo", [fichier]).toString().match(/^Pages:\s+(\d+)/m)[1]);
}
function contientDuTexte(fichier) {
  // Comme PDF.js getTextContent() : du vrai texte sur les premières pages ?
  const texte = execFileSync("pdftotext", ["-l", "3", fichier, "-"]).toString().replace(/\s/g, "");
  return texte.length > 300 * Math.min(3, nbPages(fichier));
}

// ------------------------------------------------------------ PDF avec du texte
// Le texte reste du texte : on supprime les flux identiques en double (polices
// recopiées par chaque figure LaTeX), on compresse les flux non compressés, on
// recompresse les grosses images JPEG internes, on regroupe les objets.
function remplacerReferences(obj, remap) {
  if (obj instanceof PDFDict) {
    for (const [cle, val] of obj.entries()) {
      if (val instanceof PDFRef && remap.has(val.toString())) obj.set(cle, remap.get(val.toString()));
      else remplacerReferences(val, remap);
    }
  } else if (obj instanceof PDFArray) {
    for (let i = 0; i < obj.size(); i++) {
      const val = obj.get(i);
      if (val instanceof PDFRef && remap.has(val.toString())) obj.set(i, remap.get(val.toString()));
      else remplacerReferences(val, remap);
    }
  } else if (obj instanceof PDFRawStream) {
    remplacerReferences(obj.dict, remap);
  }
}
function supprimerDoublons(doc) {
  const vus = new Map(), remap = new Map();
  for (const [ref, o] of doc.context.enumerateIndirectObjects()) {
    if (!(o instanceof PDFRawStream)) continue;
    const h = createHash("sha1").update(o.dict.toString()).update(o.getContents()).digest("hex");
    if (vus.has(h)) remap.set(ref.toString(), vus.get(h)); else vus.set(h, ref);
  }
  if (!remap.size) return 0;
  for (const [, o] of doc.context.enumerateIndirectObjects()) remplacerReferences(o, remap);
  for (const [ref, o] of doc.context.enumerateIndirectObjects())
    if (remap.has(ref.toString()) && o instanceof PDFRawStream) doc.context.delete(ref);
  return remap.size;
}
async function optimiserPdfTexte(octets) {
  const doc = await PDFDocument.load(octets, { updateMetadata: false });
  const doublons = supprimerDoublons(doc);
  let fluxCompresses = 0, imagesRecompressees = 0, imagesReduites = 0;
  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const filtre = obj.dict.get(PDFName.of("Filter"));
    const contenu = obj.getContents();
    if (!filtre && contenu.length > 64) {
      const comprime = deflateSync(contenu, { level: 9 });
      if (comprime.length < contenu.length) {
        obj.dict.set(PDFName.of("Filter"), PDFName.of("FlateDecode"));
        doc.context.assign(ref, PDFRawStream.of(obj.dict, comprime));
        fluxCompresses++;
      }
    } else if (obj.dict.get(PDFName.of("Subtype"))?.toString() === "/Image"
               && filtre?.toString() === "/FlateDecode" && contenu.length > 100 * 1024
               && !obj.dict.get(PDFName.of("SMask")) && !obj.dict.get(PDFName.of("DecodeParms"))
               && obj.dict.get(PDFName.of("BitsPerComponent"))?.toString() === "8") {
      // Grande image sans perte (Flate) : réduite à 1600 px au plus, gardée sans perte.
      const w = Number(obj.dict.get(PDFName.of("Width"))?.toString());
      const h = Number(obj.dict.get(PDFName.of("Height"))?.toString());
      const cs = obj.dict.get(PDFName.of("ColorSpace"))?.toString();
      const canaux = cs === "/DeviceGray" ? 1 : cs === "/DeviceRGB" ? 3 : 0;
      if (canaux && Math.max(w, h) > 1600) {
        const brut = (await import("node:zlib")).inflateSync(contenu);
        if (brut.length === w * h * canaux) {
          const { data, info } = await sharp(brut, { raw: { width: w, height: h, channels: canaux } })
            .resize({ width: w >= h ? 1600 : undefined, height: h > w ? 1600 : undefined })
            .raw().toBuffer({ resolveWithObject: true });
          const comprime = deflateSync(data, { level: 9 });
          if (comprime.length < contenu.length * 0.8 && info.channels === canaux) {
            obj.dict.set(PDFName.of("Width"), doc.context.obj(info.width));
            obj.dict.set(PDFName.of("Height"), doc.context.obj(info.height));
            doc.context.assign(ref, PDFRawStream.of(obj.dict, comprime));
            imagesReduites++;
          }
        }
      }
    } else if (filtre?.toString() === "/DCTDecode" && contenu.length > 150 * 1024) {
      const meta = await sharp(contenu).metadata();
      const recomprime = await sharp(contenu)
        .resize({ width: Math.min(meta.width, 2000), withoutEnlargement: true })
        .jpeg({ quality: 80, mozjpeg: true }).toBuffer();
      const m2 = await sharp(recomprime).metadata();
      if (recomprime.length < contenu.length * 0.8) {
        obj.dict.set(PDFName.of("Width"), doc.context.obj(m2.width));
        obj.dict.set(PDFName.of("Height"), doc.context.obj(m2.height));
        doc.context.assign(ref, PDFRawStream.of(obj.dict, recomprime));
        imagesRecompressees++;
      }
    }
  }
  const sortie = await doc.save({ useObjectStreams: true });
  return { octets: sortie, note: `${doublons} doublons supprimés, ${fluxCompresses} flux compressés, ${imagesReduites + imagesRecompressees} images réduites` };
}

// ------------------------------------------------------------ Scans et photos
// Une image de page → niveaux de gris si la couleur n'apporte rien → fond blanchi
// (optionnel) → redimensionnement → JPEG.
async function couleurUtile(image) {
  const { channels } = await sharp(image).resize(200).stats();
  if (channels.length < 3) return false;
  // Écart moyen entre canaux : faible = page en noir et blanc photographiée.
  const [r, g, b] = channels.map((c) => c.mean);
  return Math.max(Math.abs(r - g), Math.abs(g - b), Math.abs(r - b)) > 12;
}
// Correction d'éclairage adaptative (comme les applications de scan) : le fond de
// la page est estimé par un fort flou, puis l'image est divisée par ce fond. Le
// papier devient blanc partout (même dans les ombres) et le texte, foncé ou clair,
// garde son contraste. Dans le navigateur : même calcul sur les pixels d'un canvas.
async function corrigerEclairage(image, hauteurCible) {
  const { data, info } = await sharp(image).rotate().grayscale()
    .resize({ height: hauteurCible, withoutEnlargement: true }).raw().toBuffer({ resolveWithObject: true });
  // .grayscale() indispensable : sans lui, sharp rend le fond en 3 canaux et les
  // pixels de l'image et du fond ne correspondent plus (rayures).
  const fond = await sharp(data, { raw: info }).blur(Math.max(8, info.height / 60)).grayscale().raw().toBuffer();
  if (fond.length !== data.length) throw new Error("fond et image de tailles différentes");
  // 1. Division par le fond : le papier vaut ~255 partout.
  const divise = new Uint8Array(data.length);
  const histo = new Uint32Array(256);
  for (let i = 0; i < data.length; i++) {
    divise[i] = Math.min(255, Math.round((data[i] / Math.max(1, fond[i])) * 255));
    histo[divise[i]]++;
  }
  // 2. Contraste adapté à l'image : l'encre la plus foncée (1 % des pixels) devient
  //    noire, le papier (au-dessus de 250) blanc. Sans effet sur un scan déjà
  //    contrasté, renforce fortement le texte d'une photo pâle.
  let cumul = 0, noir = 0;
  while (noir < 250 && (cumul += histo[noir]) < data.length * 0.01) noir++;
  noir = Math.min(noir, 200);
  const blanc = 250, echelle = 255 / (blanc - noir);
  const sortie = Buffer.alloc(data.length);
  for (let i = 0; i < data.length; i++)
    sortie[i] = Math.max(0, Math.min(255, Math.round((divise[i] - noir) * echelle)));
  return sharp(sortie, { raw: { width: info.width, height: info.height, channels: 1 } });
}
async function traiterImage(image, v, hauteurCible) {
  const couleur = await couleurUtile(image);
  if (v.eclairage && !couleur) {
    const p = await corrigerEclairage(image, hauteurCible);
    return { jpeg: await p.jpeg({ quality: v.qualite, mozjpeg: v.encodeur === "mozjpeg" }).toBuffer(), couleur };
  }
  let p = sharp(image).rotate(); // orientation EXIF des photos
  if (!couleur) p = p.grayscale();
  if (v.blanchir) {
    // Niveaux : tout ce qui est plus clair que le « blanc » devient blanc pur.
    const noir = 40, blanc = v.blanc ?? 200, a = 255 / (blanc - noir);
    p = p.linear(a, -noir * a);
  }
  p = p.resize({ height: hauteurCible, withoutEnlargement: true });
  return {
    jpeg: await p.jpeg({ quality: v.qualite, mozjpeg: v.encodeur === "mozjpeg", chromaSubsampling: "4:2:0" }).toBuffer(),
    couleur,
  };
}
async function assembler(images, taillesPages) {
  const doc = await PDFDocument.create();
  for (let i = 0; i < images.length; i++) {
    const img = await doc.embedJpg(images[i]);
    const [w, h] = taillesPages[i];
    doc.addPage([w, h]).drawImage(img, { x: 0, y: 0, width: w, height: h });
  }
  return doc.save({ useObjectStreams: true });
}
function taillesDesPages(fichier, n) {
  const sortie = execFileSync("pdfinfo", ["-f", "1", "-l", String(n), fichier]).toString();
  return [...sortie.matchAll(/Page\s+\d+ size:\s+([\d.]+) x ([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
}
function rendrePages(fichier, dpi, prefixe) {
  execFileSync("pdftoppm", ["-r", String(dpi), "-png", fichier, join(TEMP, prefixe)]);
  return readdirSync(TEMP).filter((f) => f.startsWith(prefixe + "-")).sort().map((f) => join(TEMP, f));
}

const VARIANTES = [
  { id: "A", nom: "150 ppp, gris, encodeur navigateur, q60", dpi: 150, qualite: 60, encodeur: "navigateur" },
  { id: "B", nom: "150 ppp, gris, MozJPEG, q60", dpi: 150, qualite: 60, encodeur: "mozjpeg" },
  { id: "C", nom: "150 ppp, gris, fond blanchi, MozJPEG, q60", dpi: 150, qualite: 60, encodeur: "mozjpeg", blanchir: true },
  { id: "D", nom: "200 ppp, gris, fond blanchi, MozJPEG, q50", dpi: 200, qualite: 50, encodeur: "mozjpeg", blanchir: true },
  { id: "E", nom: "150 ppp, gris, éclairage corrigé, MozJPEG, q60", dpi: 150, qualite: 60, encodeur: "mozjpeg", eclairage: true },
  { id: "F", nom: "150 ppp, gris, éclairage corrigé, MozJPEG, q45", dpi: 150, qualite: 45, encodeur: "mozjpeg", eclairage: true },
].filter((v) => !process.env.VARIANTES || process.env.VARIANTES.split(",").includes(v.id));

// ------------------------------------------------------------ Agrandissements
// Rend la page 1 à 200 ppp, découpe une zone de texte et l'agrandit ×2 (zoom sur
// téléphone). Une colonne par version, avec son nom.
async function vignette(pdf, zone, etiquette) {
  const base = join(TEMP, `v-${Math.random().toString(36).slice(2)}`);
  execFileSync("pdftoppm", ["-r", "200", "-f", "1", "-l", "1", "-png", "-singlefile", pdf, base]);
  const img = sharp(`${base}.png`);
  const { width, height } = await img.metadata();
  const z = { left: Math.round(zone.x * width), top: Math.round(zone.y * height), width: Math.round(zone.w * width), height: Math.round(zone.h * height) };
  const decoupe = await img.extract(z).resize({ width: z.width * 2, kernel: "lanczos3" }).png().toBuffer();
  const m = await sharp(decoupe).metadata();
  const titre = Buffer.from(`<svg width="${m.width}" height="44"><rect width="100%" height="100%" fill="#0B3B2A"/><text x="12" y="29" font-family="Arial" font-size="22" fill="#fff">${etiquette}</text></svg>`);
  return sharp({ create: { width: m.width, height: m.height + 44, channels: 3, background: "#fff" } })
    .composite([{ input: titre, top: 0, left: 0 }, { input: decoupe, top: 44, left: 0 }]).png().toBuffer();
}
async function comparer(nomFichier, colonnes) {
  const metas = await Promise.all(colonnes.map((c) => sharp(c).metadata()));
  const largeur = metas.reduce((s, m) => s + m.width + 12, -12);
  const hauteur = Math.max(...metas.map((m) => m.height));
  let x = 0;
  const calques = colonnes.map((c, i) => { const l = { input: c, top: 0, left: x }; x += metas[i].width + 12; return l; });
  await sharp({ create: { width: largeur, height: hauteur, channels: 3, background: "#DCE4DF" } })
    .composite(calques).png({ compressionLevel: 9 }).toFile(join(SORTIE, nomFichier));
}

// ------------------------------------------------------------ Programme
const lignes = [];
const ZONE = { x: 0.08, y: 0.12, w: 0.42, h: 0.16 };

const filtre = process.argv[2];
for (const nom of readdirSync(DOSSIER).sort()) {
  if (filtre && !nom.includes(filtre)) continue;
  const chemin = join(DOSSIER, nom);
  if (statSync(chemin).isDirectory()) continue;
  const ext = extname(nom).toLowerCase();
  const court = basename(nom, ext).replace(/[^A-Za-z0-9]+/g, "-").slice(0, 30);
  const original = readFileSync(chemin);
  console.log(`\n=== ${nom} (${mo(original.length)})`);

  if (ext === ".docx" || ext === ".doc") {
    lignes.push({ nom, type: "Word", avant: original.length, resultats: [], note: "Refusé : demander d'exporter en PDF." });
    console.log("Word : refusé (exporter en PDF)");
    continue;
  }

  if (ext === ".pdf" && contientDuTexte(chemin)) {
    const t0 = Date.now();
    const { octets, note } = await optimiserPdfTexte(original);
    const garde = octets.length < original.length ? octets : original;
    const sortie = join(SORTIE, `${court}-optimise.pdf`);
    writeFileSync(sortie, garde);
    const pages = nbPages(chemin);
    console.log(`PDF texte (${pages} p.) : ${mo(original.length)} → ${mo(octets.length)} en ${Date.now() - t0} ms (${note})`);
    await comparer(`comparaison-${court}.png`, [
      await vignette(chemin, ZONE, "Original"),
      await vignette(sortie, ZONE, "Optimisé (texte conservé)"),
    ]);
    lignes.push({ nom, type: `PDF texte, ${pages} p.`, avant: original.length, resultats: [{ id: "T", nom: "texte conservé, structure optimisée", taille: garde.length, ms: Date.now() - t0 }], note });
    continue;
  }

  // Scan (PDF sans texte) ou photo.
  const estPhoto = ext === ".jpg" || ext === ".jpeg" || ext === ".png";
  const pages = estPhoto ? 1 : nbPages(chemin);
  const tailles = estPhoto ? [[595.28, 841.89]] : taillesDesPages(chemin, pages);
  if (estPhoto) {
    // Format de page A4, orienté comme la photo.
    const m = await sharp(original).rotate().metadata();
    const [w, h] = m.autoOrient ? [m.autoOrient.width, m.autoOrient.height] : [m.width, m.height];
    if (w > h) tailles[0] = [841.89, 595.28];
  }
  const resultats = [];
  const colonnes = [];
  const rendus = {};
  for (const v of VARIANTES) {
    const t0 = Date.now();
    rendus[v.dpi] ??= estPhoto ? [chemin] : rendrePages(chemin, v.dpi, `${court}-${v.dpi}`);
    const images = [];
    let enCouleur = 0;
    for (let i = 0; i < rendus[v.dpi].length; i++) {
      const hauteurCible = Math.round((tailles[i][1] / 72) * v.dpi);
      const r = await traiterImage(rendus[v.dpi][i], v, hauteurCible);
      images.push(r.jpeg);
      if (r.couleur) enCouleur++;
    }
    const octets = await assembler(images, tailles);
    const sortie = join(SORTIE, `${court}-${v.id}.pdf`);
    writeFileSync(sortie, octets);
    const ms = Date.now() - t0;
    resultats.push({ id: v.id, nom: v.nom, taille: octets.length, ms, enCouleur });
    console.log(`  ${v.id} ${v.nom.padEnd(46)} ${mo(octets.length).padStart(10)}  ${ko(octets.length / pages)}/page  ${enCouleur} page(s) gardée(s) en couleur`);
    if ((process.env.VARIANTES ? true : ["A", "C", "D"].includes(v.id))) colonnes.push(await vignette(sortie, ZONE, `${v.id} : ${mo(octets.length)}`));
  }
  // Original en premier (pour une photo : la photo mise en page sans compression).
  let refOriginal = chemin;
  if (estPhoto) {
    refOriginal = join(TEMP, `${court}-original.pdf`);
    writeFileSync(refOriginal, await assembler([await sharp(original).rotate().jpeg({ quality: 95 }).toBuffer()], tailles));
  }
  colonnes.unshift(await vignette(refOriginal, ZONE, `Original : ${mo(original.length)}`));
  await comparer(`comparaison-${court}.png`, colonnes);
  lignes.push({ nom, type: estPhoto ? "Photo" : `Scan, ${pages} p.`, avant: original.length, resultats });
}

// ------------------------------------------------------------ Rapport
let md = `# Banc d'essai de la compression\n\nDate : ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC\n\n`;
md += "Variantes pour les scans et photos :\n\n" + VARIANTES.map((v) => `- **${v.id}** : ${v.nom}`).join("\n") + "\n\n";
md += "| Document | Type | Avant | Résultat (variante : poids, par page) |\n|---|---|---|---|\n";
for (const l of lignes) {
  const pages = Number(l.type.match(/(\d+) p\./)?.[1] ?? 1);
  const res = l.resultats.length
    ? l.resultats.map((r) => `${r.id} : ${mo(r.taille)} (${ko(r.taille / pages)}/p.)`).join("<br>")
    : l.note;
  md += `| ${l.nom} | ${l.type} | ${mo(l.avant)} | ${res} |\n`;
}
md += "\nAgrandissements (zone de la page 1, zoom ×2) : fichiers `comparaison-*.png`.\n";
writeFileSync(join(SORTIE, "rapport.md"), md);
rmSync(TEMP, { recursive: true, force: true });
console.log(`\nRapport : ${join(SORTIE, "rapport.md")}`);
