// Outils communs aux scripts de test : un « navigateur sans JavaScript » qui garde
// ses cookies, ouvre des pages et envoie les vrais formulaires Next.js.
export function creerNavigateur(site) {
  const jar = new Map();
  const enteteCookies = () => [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
  function retenirCookies(res) {
    for (const c of res.headers.getSetCookie()) {
      const [paire, ...attrs] = c.split(";");
      const i = paire.indexOf("=");
      const nom = paire.slice(0, i).trim(), valeur = paire.slice(i + 1);
      if (attrs.some((a) => /max-age=0\b/i.test(a)) || valeur === "") jar.delete(nom);
      else jar.set(nom, valeur);
    }
  }
  const decoder = (s) =>
    s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

  return {
    jar,
    sessionPresente: () => [...jar.keys()].some((n) => /^sb-.*-auth-token/.test(n)),
    oublier: () => jar.clear(),
    // Formulaires d'une page : champs cachés et noms des champs (valeur par défaut).
    formulaires(html) {
      return [...html.matchAll(/<form[^>]*>([\s\S]*?)<\/form>/g)].map((m) => {
        const champs = {};
        for (const i of m[1].matchAll(/<input([^>]*)>/g)) {
          const nom = i[1].match(/name="([^"]*)"/)?.[1];
          const type = i[1].match(/type="([^"]*)"/)?.[1];
          if (!nom || type === "radio" || type === "checkbox") continue;
          champs[decoder(nom)] = decoder(i[1].match(/value="([^"]*)"/)?.[1] ?? "");
        }
        return { champs, texte: m[1] };
      });
    },
    async ouvrir(chemin) {
      const res = await fetch(site + chemin, { headers: { cookie: enteteCookies() }, redirect: "manual" });
      retenirCookies(res);
      return { res, html: await res.text() };
    },
    async envoyer(chemin, form, valeurs) {
      const fd = new FormData();
      for (const [k, v] of Object.entries({ ...form.champs, ...valeurs })) if (v !== undefined) fd.append(k, v);
      const res = await fetch(site + chemin, {
        method: "POST", body: fd, headers: { cookie: enteteCookies() }, redirect: "manual",
      });
      retenirCookies(res);
      return { res, html: await res.text() };
    },
  };
}

// Destination d'une redirection : en-tête Location (307/303), ou balise
// <meta http-equiv="refresh"> quand la redirection a lieu pendant le streaming.
export function destination({ res, html }) {
  const loc = res.headers.get("location");
  if (loc) return loc;
  const meta = html.match(/http-equiv="refresh" content="\d+;url=([^"]+)"/i);
  return meta ? meta[1].replace(/&amp;/g, "&") : null;
}
