// Tuiles « Choisir une matière » (maquette Accueil). Au survol, le dessin se soulève ;
// à l'arrivée, les tuiles montent en cascade (AnimationsAccueil).
import Link from "next/link";

const COURBE = "M24 167.5 L36 167.0 L48 166.1 L60 164.7 L72 162.4 L84 158.8 L96 153.6 L108 146.5 L120 137.2 L132 125.6 L144 112.2 L156 97.7 L168 83.0 L180 69.7 L192 58.9 L204 52.1 L216 50.0 L228 52.8 L240 60.2 L252 71.0 L264 83.9 L276 97.2 L288 109.3 L300 119.0 L312 125.5 L324 129.0 L336 130.0 L348 129.8 L360 129.8 L372 131.0 L384 134.1 L396 138.9 L408 144.8 L420 150.8";
const BARRES = [[104, 138.9, 57.1], [132, 109.9, 86.1], [160, 76.1, 119.9], [188, 52.9, 143.1], [216, 53.7, 142.3], [244, 77.3, 118.7], [272, 107.5, 88.5], [300, 126.3, 69.7]];
const dessin = "pointer-events-none absolute transition-transform duration-500 ease-out group-hover:-translate-y-1 group-hover:scale-[1.04]";

const TUILES = [
  {
    id: "maths", nom: "Mathématiques", exemples: "Séries entières, réduction, intégrales à paramètre, probabilités",
    fond: "bg-vert-fonce text-white", texte: "text-texte-sur-fonce", large: true,
    image: (
      <svg viewBox="0 0 440 220" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`${dessin} right-4 bottom-3 w-[290px] lg:right-6 lg:w-[min(56%,330px)]`}>
        {BARRES.map(([x, y, h]) => <rect key={x} x={x} y={y} width="28" height={h} fill="rgba(143,201,168,0.16)" stroke="#8FC9A8" strokeWidth="1.2" />)}
        <path d="M12 196H428M24 212V14" stroke="#8FC9A8" strokeWidth="1.6" />
        <path d="m422 191 7 5-7 5M19 20l5-7 5 7" stroke="#8FC9A8" strokeWidth="1.6" />
        <path d={COURBE} stroke="#F4C44E" strokeWidth="3.5" data-anim="trace" />
      </svg>
    ),
  },
  {
    id: "physique", nom: "Physique", exemples: "Thermodynamique, électromagnétisme, mécanique, optique",
    fond: "bg-vert-moyen text-white", texte: "text-[#E3F3E9]",
    image: (
      <svg viewBox="0 0 200 120" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`${dessin} right-3.5 bottom-4 h-[81px] w-[135px] lg:h-[90px] lg:w-[150px]`}>
        <path d="M2 60H198" stroke="#FFFFFF" strokeWidth="1.2" strokeDasharray="2 6" />
        <path d="M100 8c17 32 17 72 0 104c-17-32-17-72 0-104z" fill="rgba(255,255,255,0.18)" stroke="#FFFFFF" strokeWidth="2" />
        <path d="M6 28H100L186 60M6 60H100L186 60M6 92H100L186 60" stroke="#BFE3CB" strokeWidth="2.2" />
        <circle cx="186" cy="60" r="4.5" fill="#FFFFFF" />
      </svg>
    ),
  },
  {
    id: "chimie", nom: "Chimie", exemples: "Oxydoréduction, cinétique, thermochimie, chimie organique",
    fond: "bg-menthe text-texte", texte: "text-[#2B4A3A]",
    image: (
      <svg viewBox="0 0 200 120" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`${dessin} right-3.5 bottom-4 h-[81px] w-[135px] lg:h-[90px] lg:w-[150px]`}>
        <path d="M70.0 32.0 L99.4 49.0 L99.4 83.0 L70.0 100.0 L40.6 83.0 L40.6 49.0Z" fill="rgba(255,255,255,0.5)" stroke="#0B3B2A" strokeWidth="2.6" />
        <circle cx="70" cy="66" r="19" stroke="#0B3B2A" strokeWidth="2" />
        <path d="M99.4 49.0L129 32L158 49L187 32M126.500 32V8M132 32V8" stroke="#0B3B2A" strokeWidth="2.6" />
        <circle cx="129" cy="7" r="6" fill="#157A4B" /><circle cx="158" cy="49" r="6" fill="#157A4B" />
      </svg>
    ),
  },
  {
    id: "si", nom: "Sciences de l'ingénieur", exemples: "Asservissements, mécanique des solides, automatique",
    fond: "bg-jaune text-texte", texte: "text-[#4A3A08]",
    image: (
      <svg viewBox="0 0 200 120" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`${dessin} right-3.5 bottom-4 h-[81px] w-[135px] lg:h-[90px] lg:w-[150px]`}>
        <path d="M4 42H26M50 42H70M112 42H128M170 42H196M182 42V96H112M70 96H38V54" stroke="#12211B" strokeWidth="2.2" />
        <circle cx="38" cy="42" r="12" fill="#FBE3A4" stroke="#12211B" strokeWidth="2.2" />
        <path d="M33 42h10M38 37v10" stroke="#12211B" strokeWidth="2" />
        <rect x="70" y="26" width="42" height="32" fill="#FBE3A4" stroke="#12211B" strokeWidth="2.2" />
        <rect x="128" y="26" width="42" height="32" fill="#FBE3A4" stroke="#12211B" strokeWidth="2.2" />
        <rect x="70" y="80" width="42" height="32" fill="#FFFFFF" stroke="#12211B" strokeWidth="2.2" />
        <path d="m64 37 6 5-6 5M122 37l6 5-6 5M190 37l6 5-6 5M33 60l5-6 5 6" stroke="#12211B" strokeWidth="2.2" />
      </svg>
    ),
  },
  {
    id: "info", nom: "Informatique", exemples: "Algorithmique, programmation Python, bases de données",
    fond: "bg-vert-pale text-texte", texte: "text-[#3E4E45]",
    image: (
      <svg viewBox="0 0 200 120" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`${dessin} right-3.5 bottom-4 h-[81px] w-[135px] lg:h-[90px] lg:w-[150px]`}>
        <path d="M100 16 50 58M100 16l50 42M50 58 24 102M50 58l26 44M150 58l-26 44M150 58l26 44" stroke="#0B3B2A" strokeWidth="2.2" />
        {[[100, 16, 1], [50, 58, 0], [150, 58, 1], [24, 102, 0], [76, 102, 0], [124, 102, 1], [176, 102, 0]].map(([x, y, v]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="9" fill={v ? "#157A4B" : "#FFFFFF"} stroke="#0B3B2A" strokeWidth="2.2" />
        ))}
      </svg>
    ),
  },
  {
    id: "francais", nom: "Français", exemples: "Dissertation, résumé de texte", fond: "bg-vert text-white", texte: "text-texte-sur-fonce",
    image: <span aria-hidden="true" className={`${dessin} right-4 bottom-5 text-[96px] leading-[0.8] font-bold tracking-tighter whitespace-nowrap text-[#8FC9A8] lg:text-[120px]`}>«&nbsp;»</span>,
  },
  {
    id: "anglais", nom: "Anglais", exemples: "Version, thème, essay", fond: "bg-menthe text-texte", texte: "text-[#2B4A3A]",
    image: <span aria-hidden="true" className={`${dessin} right-4 -bottom-3.5 text-[96px] leading-[0.8] font-bold tracking-tighter whitespace-nowrap text-vert-moyen lg:text-[120px]`}>“&nbsp;”</span>,
  },
];

export function TuilesMatieres() {
  return (
    <div data-anim="groupe" className="grid grid-cols-2 lg:grid-cols-4">
      {TUILES.map((t) => (
        <Link key={t.id} href={`/parcourir?matiere=${t.id}`}
          className={`group relative overflow-hidden p-4 active:brightness-95 lg:min-h-[250px] lg:p-6 ${t.fond} ${t.large ? "col-span-2 h-52 lg:h-auto" : "h-40 lg:h-auto"}`}>
          <span className="relative flex max-w-[230px] flex-col gap-2">
            <span className={`font-bold leading-tight ${t.large ? "text-[23px] lg:text-[26px]" : "text-[17px] lg:text-xl"}`}>{t.nom}</span>
            <span className={`hidden text-[15px] leading-snug lg:block ${t.texte}`}>{t.exemples}</span>
          </span>
          {t.image}
        </Link>
      ))}
    </div>
  );
}
