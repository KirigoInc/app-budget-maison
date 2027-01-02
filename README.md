# app-budget-maison

Appli web de budget partagé à deux, installable sur téléphone. Les données vivent dans un Google Sheets partagé.

- `src/` : l'appli (TypeScript, Preact, Vite), publiée sur GitHub Pages
- `script/Code.gs` : l'API, collée dans Apps Script depuis le classeur
- `tests/` : calculs, script exécuté avec des doubles des services Google, parcours dans un vrai navigateur

```sh
npm ci
npm test        # calculs et script
npm run e2e     # parcours Chromium ; WEBKIT=1 pour ajouter WebKit
npm run dev     # avec VITE_API_URL et VITE_GOOGLE_CLIENT_ID dans .env.local
```

Mise en ligne pas à pas : [docs/mise-en-ligne.md](docs/mise-en-ligne.md).

## Sur le serveur

L'appli est aussi livrée pour https://budget.kirigoinc.fr/ et, avec un classeur d'essai, https://budget-test.kirigoinc.fr/. `outils/assembler.sh` compose la livraison ; chaque modification de `main` la pousse sur la branche `livraison-test`, et le workflow « Mettre en ligne » la recopie sur `livraison`. Détails dans [le guide](docs/mise-en-ligne.md#sur-le-serveur).

Le dépôt est destiné à être public : ni adresse e-mail, ni prénom, ni montant réel, ni identifiant de fichier Drive.
