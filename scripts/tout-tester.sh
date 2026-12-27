#!/usr/bin/env bash
# Lance tous les tests du projet, l'un après l'autre, et résume.
# Prérequis : `npm run build && npx next start -p 3131` dans un autre terminal.
# Lancement : bash scripts/tout-tester.sh [http://localhost:3131]
SITE="${1:-http://localhost:3131}"
cd "$(dirname "$0")/.." || exit 1
echecs=0
lancer() {
  printf "%-36s " "$1"
  if sortie=$(timeout 900 node --env-file=.env "scripts/$1" "$SITE" 2>&1); then echo "OK"; else echo "ÉCHEC"; echo "$sortie" | grep -E "ÉCHEC|erreur" | head -5 | sed 's/^/    /'; echecs=$((echecs+1)); fi
}
for s in verifier-supabase.mjs verifier-stockage.mjs verifier-reference.mjs verifier-profils.mjs verifier-documents.mjs \
         verifier-session.mjs verifier-connexion.mjs verifier-inscription.mjs verifier-parcourir.mjs \
         tester-publication-navigateur.mjs tester-espace-navigateur.mjs tester-signalements.mjs tester-moderation.mjs tester-administration.mjs; do
  lancer "$s"
done
echo
[ "$echecs" -eq 0 ] && echo "Tous les tests sont passés." || echo "$echecs test(s) en échec."
exit "$echecs"
