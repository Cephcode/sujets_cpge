"use client";
// Animations au défilement de l'accueil (GSAP et ScrollTrigger).
// Chargées seulement sur l'accueil, une fois la page affichée et le téléphone au
// repos : elles ne retardent jamais l'affichage. Seuls les éléments encore hors
// de l'écran sont animés (rien ne disparaît sous les yeux de l'élève). Rien ne se
// passe si le téléphone demande moins d'animations.
import { useEffect } from "react";

export function AnimationsAccueil() {
  useEffect(() => {
    let annule = false;
    let nettoyer: (() => void) | undefined;

    async function lancer() {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      if (annule) return;
      gsap.registerPlugin(ScrollTrigger);
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // Sur téléphone, la barre du bas cache les 78 derniers pixels de l'écran.
        const bas = window.innerHeight - (document.querySelector(".barre-du-bas")?.getBoundingClientRect().height ?? 0);
        const horsEcran = (el: Element) => el.getBoundingClientRect().top > bas;

        // Logos des CPGE, tuiles des matières, ajouts récents : montent en cascade.
        for (const groupe of document.querySelectorAll<HTMLElement>("[data-anim='groupe']")) {
          const enfants = [...groupe.children].filter(horsEcran);
          if (!enfants.length) continue;
          gsap.set(enfants, { opacity: 0, y: 28 });
          ScrollTrigger.batch(enfants, {
            start: "top 92%",
            once: true,
            onEnter: (lot) => gsap.to(lot, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out", stagger: 0.08, overwrite: true, clearProps: "opacity,transform" }),
          });
        }

        // Courbe de la tuile Mathématiques : se dessine quand la tuile arrive.
        for (const trace of document.querySelectorAll<SVGPathElement>("[data-anim='trace']")) {
          if (!horsEcran(trace)) continue;
          const longueur = trace.getTotalLength();
          gsap.fromTo(trace, { strokeDasharray: longueur, strokeDashoffset: longueur }, {
            strokeDashoffset: 0, duration: 1.4, ease: "power2.inOut",
            scrollTrigger: { trigger: trace, start: "top 90%", once: true },
          });
        }

        // Photo : léger effet de profondeur quand elle sort de l'écran.
        const photo = document.querySelector<HTMLElement>("[data-anim='profondeur']");
        if (photo?.parentElement)
          gsap.to(photo, {
            yPercent: -10, ease: "none",
            scrollTrigger: { trigger: photo.parentElement, start: "top top", end: "bottom top", scrub: 0.4 },
          });
      });
      nettoyer = () => mm.revert();
    }

    // Après l'affichage complet, quand le navigateur n'a plus rien d'urgent à faire.
    const auRepos = window.requestIdleCallback as typeof window.requestIdleCallback | undefined;
    const attendre = (f: () => void) => (auRepos ? auRepos(f, { timeout: 2000 }) : setTimeout(f, 300));
    const demarrer = () => attendre(() => void lancer());
    if (document.readyState === "complete") demarrer();
    else window.addEventListener("load", demarrer, { once: true });

    return () => {
      annule = true;
      window.removeEventListener("load", demarrer);
      nettoyer?.();
    };
  }, []);
  return null;
}
