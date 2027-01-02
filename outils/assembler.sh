#!/usr/bin/env bash
# Compose une livraison pour le serveur : outils/assembler.sh <dossier de sortie vide>
# Lit VITE_API_URL, VITE_API_URL_TEST et VITE_GOOGLE_CLIENT_ID dans l'environnement.
set -euo pipefail

[ $# -eq 1 ] || { echo "Usage : $0 <dossier de sortie vide>" >&2; exit 1; }
mkdir -p "$1"
sortie=$(cd "$1" && pwd)
[ -z "$(ls -A "$sortie")" ] || { echo "Le dossier de sortie n'est pas vide : $sortie" >&2; exit 1; }
cd "$(dirname "$0")/.."

# Toujours définies, même vides : un fichier .env ne doit rien ajouter, et l'essai ne prend jamais l'adresse de production.
enligne=${VITE_API_URL:-}
essai=${VITE_API_URL_TEST:-}
[ -z "$essai" ] || [ "$essai" != "$enligne" ] || { echo "VITE_API_URL_TEST est l'adresse de production." >&2; exit 1; }
export VITE_GOOGLE_CLIENT_ID=${VITE_GOOGLE_CLIENT_ID:-} VITE_BASE=/

version="$(git show -s --format=%cd --date=format:%Y.%m.%d HEAD)-$(git rev-parse --short HEAD)"
echo "$version" > "$sortie/VERSION"
VITE_API_URL=$enligne VITE_ESSAI='' npx --no-install vite build --outDir "$sortie/app-enligne" --emptyOutDir
VITE_API_URL=$essai VITE_ESSAI=1 npx --no-install vite build --outDir "$sortie/app-test" --emptyOutDir
cp -R exploitation "$sortie/exploitation"

speciaux=$(find "$sortie" ! -type f ! -type d)
[ -z "$speciaux" ] || { echo "Ni lien ni fichier spécial dans une livraison : $speciaux" >&2; exit 1; }
(cd "$sortie" && find . -type f ! -path ./SOMMES -print0 | LC_ALL=C sort -z | xargs -0 sha256sum > SOMMES)
echo "Livraison $version prête dans $sortie"
