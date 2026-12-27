// Charte d'utilisation. Projet rédigé le 27/12/2026, à valider par le responsable
// du projet (et le bureau des CPGE) avant la mise en service.
import type { Metadata } from "next";
import Link from "next/link";
import { EnteteSite } from "@/components/site/EnteteSite";

export const metadata: Metadata = {
  title: "Charte d'utilisation | Sujets CPGE",
  description: "Les règles simples pour partager des sujets sur Sujets CPGE.",
};

function Bloc({ id, titre, children }: { id?: string; titre: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mt-8 scroll-mt-6">
      <h2 className="text-xl font-bold text-vert-fonce">{titre}</h2>
      <div className="mt-2 space-y-2 leading-relaxed">{children}</div>
    </section>
  );
}

export default function Charte() {
  return (
    <div className="flex flex-1 flex-col">
      <EnteteSite />
      <main className="mx-auto w-full max-w-2xl px-4 pt-6 pb-16 text-texte">
        <h1 className="text-3xl font-bold text-vert">Charte d&apos;utilisation</h1>
        <p className="mt-3 text-lg leading-relaxed">
          Sujets CPGE est fait par et pour les élèves des classes préparatoires du Burkina Faso. Pour
          qu&apos;il reste utile et sûr pour tous, chaque élève qui publie s&apos;engage à respecter ces
          règles simples.
        </p>

        <Bloc titre="1. Partager des documents utiles">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Publiez des sujets de devoirs, de concours blancs, d&apos;interrogations, des exercices et leurs corrigés.</li>
            <li>Choisissez la bonne matière, la bonne CPGE, la bonne filière et la bonne année, et donnez un titre clair.</li>
            <li>Vérifiez que le document n&apos;est pas déjà en ligne avant de le publier.</li>
            <li>Envoyez un document lisible : pages complètes, dans le bon ordre, photographiées à plat et en bonne lumière.</li>
          </ul>
        </Bloc>

        <Bloc titre="2. Protéger les personnes">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Masquez les noms, les notes, les INE et toute information personnelle qui figurent sur les copies, les vôtres comme celles des autres.</li>
            <li>Ne publiez jamais une copie corrigée d&apos;un camarade sans son accord.</li>
            <li>Les documents publiés sont visibles par tout le monde : ne publiez rien que vous ne voudriez pas voir circuler.</li>
          </ul>
        </Bloc>

        <Bloc titre="3. Rester respectueux">
          <ul className="list-disc space-y-1.5 pl-5">
            <li>Aucun contenu insultant, moqueur, discriminatoire ou contraire à la loi.</li>
            <li>Aucun document sans rapport avec les études (publicité, images personnelles, etc.).</li>
          </ul>
        </Bloc>

        <Bloc id="signaler" titre="4. Signaler un problème">
          <p>
            Si un document pose problème (doublon, illisible, informations personnelles, hors charte),
            ouvrez sa fiche et touchez « Signaler ce document ». Il faut être inscrit. Quand plusieurs
            élèves signalent le même document, il est masqué en attendant la décision des modérateurs.
          </p>
        </Bloc>

        <Bloc titre="5. Le rôle des modérateurs">
          <p>
            Les documents sont en ligne dès leur publication. Chaque semaine, des modérateurs des CPGE
            les vérifient. Un document qui ne respecte pas cette charte est retiré, c&apos;est-à-dire
            supprimé avec son fichier. En cas d&apos;abus répétés, un compte peut être supprimé.
          </p>
        </Bloc>

        <Bloc titre="6. Votre compte">
          <p>
            Un compte par élève, avec votre propre INE. Gardez votre mot de passe pour vous : le site
            n&apos;envoie pas d&apos;e-mail, il ne pourra être réinitialisé que par un administrateur.
            Vous pouvez à tout moment modifier ou supprimer vos documents dans « Mon espace ».
          </p>
        </Bloc>

        <p className="mt-10 text-sm text-texte-doux">
          Vos données personnelles sont traitées selon les{" "}
          <Link href="/confidentialite" className="text-vert underline">règles de confidentialité</Link>.
        </p>
      </main>
    </div>
  );
}
