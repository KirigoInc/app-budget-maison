# Mettre l'appli en ligne

Compte environ 45 minutes sur un ordinateur, puis 5 minutes par téléphone. Trois valeurs sont à garder sous la main dans un bloc-notes : l'ID client Google (étape 1), l'adresse du script (étape 2) et l'adresse de l'appli (étape 3). Aucune n'est un secret. N'écris en revanche jamais les deux adresses e-mail ni l'id du classeur dans le dépôt.

Les menus de Google et de GitHub changent parfois de nom. Les libellés anglais sont entre parenthèses.

## 1. Google : l'identifiant de connexion

1. Ouvre https://console.cloud.google.com/auth/clients avec le compte Google propriétaire du classeur. Crée un projet si Google le demande, par exemple « Budget ».
2. Au premier passage, Google demande de configurer la plateforme d'authentification :
   - Nom de l'application : « Budget à deux ». Adresse d'assistance : la tienne.
   - Audience : **Externe** (External).
   - Coordonnées : ton adresse. Accepte les conditions, puis crée.
   - N'ajoute pas de logo : il déclencherait une procédure de validation inutile ici.
3. Dans **Audience**, clique sur **Publier l'application** (Publish app) et confirme. Sinon, seuls les comptes déclarés comme testeurs peuvent se connecter.
4. Dans **Clients**, clique sur **Créer un client** (Create client), type **Application Web** (Web application).
   - Origine JavaScript autorisée : `https://kirigoinc.github.io`
   - URI de redirection autorisé : `https://kirigoinc.github.io/app-budget-maison/` (avec la barre oblique à la fin, tout en minuscules)
5. Copie l'**ID client**, qui se termine par `.apps.googleusercontent.com`. Le code secret affiché à côté ne sert pas : ne le copie nulle part.

Ces adresses dépendent du nom du compte GitHub. S'il change, rouvre le client dans **Clients**, remplace l'origine et l'URI de redirection, puis enregistre : l'ID client reste le même.

Google annonce de 5 minutes à quelques heures avant qu'un changement d'adresse soit pris en compte.

## 2. Google Sheets : le script

1. Ouvre le classeur, puis **Extensions > Apps Script**. Si tu as plusieurs comptes Google ouverts et que la page affiche une erreur, recommence dans une fenêtre privée avec le seul bon compte.
2. Efface le contenu de `Code.gs`, colle tout le contenu de `script/Code.gs` du dépôt, puis enregistre.
3. Ouvre **Paramètres du projet** (roue dentée), tout en bas **Propriétés du script**, et ajoute :

   | Propriété | Valeur |
   | --- | --- |
   | `CLIENT_ID` | l'ID client de l'étape 1 |
   | `EMAIL_A` | l'adresse Google de la première personne (`nom_a` dans l'onglet Reglages) |
   | `EMAIL_B` | l'adresse Google de la deuxième personne (`nom_b`) |

4. Reviens dans l'éditeur, choisis la fonction **installer** en haut, puis clique sur **Exécuter**.
5. Google demande l'autorisation et prévient que l'application n'est pas validée, ce qui est normal pour un script personnel : **Paramètres avancés**, puis **Accéder au projet**, puis autorise.
6. Le journal d'exécution doit afficher « Installation terminée. » Tous les onglets sont maintenant dans le classeur.
7. Clique sur **Déployer > Nouveau déploiement**, roue dentée, **Application Web** :
   - Exécuter en tant que : **Moi**
   - Qui a accès : **Tout le monde** (Anyone). Ne prends pas « Tout utilisateur disposant d'un compte Google » : l'appli ne pourrait plus appeler le script.
8. Copie l'**URL de l'application Web**, qui se termine par `/exec`.
9. Vérifie : ouvre cette adresse dans une fenêtre privée. Tu dois lire « Le script Budget à deux répond. »

« Tout le monde » veut dire que l'adresse répond à tous, pas que les données sont lisibles : sans connexion avec l'un des deux comptes, le script refuse.

L'autorisation porte sur tous les classeurs du compte, car Google n'offre pas d'autorisation limitée à un seul classeur pour une application web. Le code n'ouvre que celui-ci.

## 3. GitHub : la mise en ligne

1. Rends le dépôt public : **Settings > General**, tout en bas **Change visibility**. Avec un compte gratuit, GitHub Pages l'exige.
2. **Settings > Pages**, « Build and deployment », Source : **GitHub Actions**.
3. **Settings > Secrets and variables > Actions**, onglet **Variables**, **New repository variable**, deux fois :
   - `VITE_API_URL` : l'adresse `/exec` de l'étape 2
   - `VITE_GOOGLE_CLIENT_ID` : l'ID client de l'étape 1
4. Onglet **Actions > Vérifier et publier > Run workflow**, branche `main`.
5. Quand les deux étapes sont vertes, ouvre https://kirigoinc.github.io/app-budget-maison/ et connecte-toi depuis l'ordinateur pour un premier essai.

Ensuite, chaque modification fusionnée dans `main` est vérifiée puis publiée toute seule.

## Sur le serveur

GitHub Pages continue de marcher pendant la transition. Deux adresses s'ajoutent : https://budget.kirigoinc.fr/ et https://budget-test.kirigoinc.fr/, cette dernière reliée à un **autre** classeur, rempli de données inventées, avec son propre script (étape 2).

1. Dans le client Google de l'étape 1, ajoute sans rien retirer :
   - Origines JavaScript autorisées : `https://budget.kirigoinc.fr` et `https://budget-test.kirigoinc.fr`
   - URI de redirection autorisés : `https://budget.kirigoinc.fr/` et `https://budget-test.kirigoinc.fr/` (avec la barre oblique à la fin)
2. Dans les variables GitHub de l'étape 3, ajoute `VITE_API_URL_TEST` : l'adresse `/exec` du script du classeur d'essai. Tant qu'elle manque, la version d'essai affiche « Appli à configurer ».

Chaque modification fusionnée dans `main` est livrée sur la branche `livraison-test`, que sert l'adresse d'essai. Une fois essayée : **Actions > Mettre en ligne > Run workflow**. La branche `livraison`, que sert la vraie adresse, pointe alors sur exactement la même livraison. Ces deux branches sont écrites par GitHub : n'y modifie rien à la main.

## 4. Installer sur les téléphones

**Android, avec Chrome** : ouvre l'adresse de l'appli, menu à trois points, **Ajouter à l'écran d'accueil**, puis **Installer**. Ouvre l'icône et connecte-toi.

**iPhone, avec Safari** : ouvre l'adresse, bouton **Partager**, **Sur l'écran d'accueil**, **Ajouter**. Ouvre l'icône **avant** de te connecter, puis connecte-toi depuis l'icône : Safari et l'appli installée ne partagent pas leur connexion.

**Si la connexion ne revient pas dans l'appli installée** : connecte-toi dans Safari, va dans **Réglages > Connecter un autre appareil**, puis saisis le code affiché dans l'appli installée avec **J'ai un code de connexion**.

## 5. Vérifier

- [ ] Une dépense saisie sur un téléphone apparaît sur l'autre après quelques instants, ou avec **Réglages > Synchroniser maintenant**.
- [ ] En mode avion, l'appli s'ouvre et accepte une dépense, envoyée une seule fois au retour du réseau.
- [ ] Un troisième compte Google est refusé avec « Ce compte Google n'a pas accès à ce budget. »
- [ ] Le lendemain, l'appli installée s'ouvre sans redemander la connexion, surtout sur l'iPhone.
- [ ] Un cadeau caché à l'autre n'apparaît pas sur son téléphone.
- [ ] Supprime ensuite les dépenses d'essai depuis l'appli.

## Au quotidien

**Partager le classeur.** L'appli marche pour les deux sans partage. Si tu partages le classeur, la personne qui l'ouvre directement y verra tout, y compris les cadeaux cachés.

**Mettre à jour le script.** Colle le nouveau `Code.gs`, enregistre, puis **Déployer > Gérer les déploiements**, crayon, Version : **Nouvelle version**, **Déployer**. Ne crée pas de nouveau déploiement : l'adresse changerait. Avant de déployer, relance `installer` si la mise à jour le demande : elle ajoute les onglets et les colonnes qui manquent, sans rien supprimer. L'appli et le script peuvent être mis à jour dans n'importe quel ordre : tant que le script est l'ancien, l'appli masque les fonctions qu'il ne connaît pas.

**Revenir en arrière.** Dans le classeur : **Fichier > Historique des versions**. L'appli propose aussi un export CSV des dépenses dans Réglages.

**Changer une adresse e-mail autorisée.** Modifie `EMAIL_A` ou `EMAIL_B` dans les propriétés du script, puis exécute la fonction `oublierComptes`. Elle déconnecte tous les appareils.

## En cas de problème

| Ce que tu vois | Quoi faire |
| --- | --- |
| Google affiche `redirect_uri_mismatch` | L'URI de redirection doit être identique au caractère près, barre finale comprise. Attends quelques minutes après une correction. |
| « Appli à configurer » | Les deux variables GitHub manquent. Ajoute-les puis relance le workflow. |
| « Le script répond, mais sa configuration est incomplète. » | Une propriété du script manque, ou `installer` n'a pas été exécutée. |
| La page du script demande une connexion Google | L'accès du déploiement n'est pas « Tout le monde ». Corrige-le dans Gérer les déploiements. |
| « Ce compte Google n'a pas accès à ce budget. » | L'adresse ne correspond ni à `EMAIL_A` ni à `EMAIL_B`. |
| « La colonne … manque » ou « L'onglet … manque » | Exécute `installer` depuis l'éditeur du script. |
| Le workflow est vert mais « publier » est ignoré | Les variables manquent, ou le lancement n'est pas sur `main`. |
| « publier » échoue sur Pages | La source de Pages n'est pas GitHub Actions. |
