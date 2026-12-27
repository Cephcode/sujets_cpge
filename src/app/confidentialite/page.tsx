// Règles de confidentialité. Texte validé le 27/12/2026.
// À mettre à jour avant la mise en service : responsable des données (vrai nom
// ou bureau des CPGE) et, si besoin, relecture juridique.
import type { Metadata } from "next";
import Link from "next/link";

const CONTACT = "sujets.cpge.bf@gmail.com";
const RESPONSABLE = "Le codeur fou";

export const metadata: Metadata = {
  title: "Règles de confidentialité | Sujets CPGE",
  description: "Les données collectées par Sujets CPGE, leur usage et vos droits.",
};

function Section({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-xl font-bold text-[#0B3B2A]">{titre}</h2>
      <div className="mt-2 space-y-2 leading-relaxed">{children}</div>
    </section>
  );
}

export default function Confidentialite() {
  const mail = (
    <a href={`mailto:${CONTACT}`} className="font-semibold text-[#0E5A3A] underline">
      {CONTACT}
    </a>
  );

  return (
    <main className="mx-auto w-full max-w-2xl p-6 pb-16 text-[#12211B]">
      <p>
        <Link href="/" className="text-[#0E5A3A] underline">
          Sujets CPGE
        </Link>
      </p>
      <h1 className="mt-4 text-3xl font-bold text-[#0E5A3A]">Règles de confidentialité</h1>
      <p className="mt-2 text-sm text-[#46564D]">Dernière mise à jour : 27 décembre 2026</p>

      <Section titre="Qui gère le site">
        <p>
          Sujets CPGE est un site de partage de sujets entre élèves des classes préparatoires du
          Burkina Faso (CPGE du MENAPLN, EPO, 2iE, INSUP La Salle). Il est géré par {RESPONSABLE},
          responsable des données. Contact : {mail}
        </p>
      </Section>

      <Section titre="Les données que nous collectons">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Votre compte</strong> : votre adresse e-mail. Si vous vous connectez avec
            Google, Google nous transmet aussi votre nom et votre photo de profil. Nous ne
            recevons jamais votre mot de passe Google.
          </li>
          <li>
            <strong>Votre profil d&apos;élève</strong> : CPGE, nom, prénom, INE, niveau, et la
            date à laquelle vous avez accepté la charte.
          </li>
          <li>
            <strong>Vos publications</strong> : les documents que vous envoyez et leurs
            informations (titre, matière, année...), ainsi que les signalements que vous faites.
          </li>
        </ul>
      </Section>

      <Section titre="Pourquoi">
        <ul className="list-disc space-y-2 pl-5">
          <li>Pour vous permettre de publier, modifier et supprimer vos documents.</li>
          <li>
            L&apos;INE sert à vérifier que chaque compte appartient à un vrai élève de CPGE, et à
            empêcher les comptes en double.
          </li>
          <li>Pour permettre aux modérateurs de vérifier les documents publiés.</li>
        </ul>
      </Section>

      <Section titre="Qui voit quoi">
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Votre INE n&apos;est jamais affiché.</strong> Seuls vous et les
            administrateurs du site pouvez le voir.
          </li>
          <li>
            Votre nom n&apos;apparaît pas à côté des documents que vous publiez. Les modérateurs
            et les administrateurs voient qui a publié un document.
          </li>
          <li>
            <strong>Les documents publiés sont publics.</strong> Toute personne qui a le lien
            d&apos;un fichier peut l&apos;ouvrir.{" "}
            <strong>
              N&apos;envoyez pas de copie qui porte votre nom ou celui d&apos;un camarade
            </strong>{" "}
            : masquez-le avant de publier.
          </li>
        </ul>
      </Section>

      <Section titre="Ce que nous ne faisons pas">
        <p>
          Nous ne vendons ni ne partageons vos données. Le site n&apos;affiche aucune publicité,
          n&apos;utilise aucun outil de suivi ou de statistiques, et ne vous envoie aucun e-mail.
          Il utilise seulement les cookies nécessaires pour garder votre session ouverte.
        </p>
      </Section>

      <Section titre="Où sont vos données">
        <p>
          Elles sont hébergées par Supabase, sur des serveurs situés en Irlande (Union
          européenne). Le site lui-même est servi par Vercel. La connexion avec Google passe par
          Google.
        </p>
      </Section>

      <Section titre="Combien de temps">
        <p>
          Vos données sont conservées tant que votre compte existe. Quand votre compte est
          supprimé, votre profil, votre INE et vos documents sont supprimés.
        </p>
      </Section>

      <Section titre="Vos droits">
        <p>
          Vous pouvez modifier ou supprimer vos documents vous-même dans « Mon espace ». Pour
          consulter, corriger ou supprimer vos données ou votre compte, écrivez à {mail} depuis
          l&apos;adresse liée à votre compte.
        </p>
      </Section>
    </main>
  );
}
