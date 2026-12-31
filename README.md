# MAP by Buntu • Migration de test

La branche migration/typescript-vite démarre avec un budget vide. Aucune opération, aucun projet, aucun article, aucune pièce jointe ni sauvegarde initiale. Les catégories et le mois courant permettent de commencer la saisie. La première ouverture crée la clé locale. Le premier enregistrement crée le budget chiffré.

## Essayer sur ordinateur

Télécharger MAP-Test-local dans les artefacts du contrôle GitHub Actions de cette branche. Décompresser et suivre LIRE-MOI.txt. Node.js 24 est nécessaire. Le serveur écoute uniquement sur 127.0.0.1 au port 8805. Aucune publication Pages.

## Construire depuis les sources

Avec Node.js 24, Bash, curl, tar et OpenSSL, exécuter dans le dossier du projet

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
bash scripts/readers.sh
npm run build
node ouvrir.cjs
```

Le téléchargement des lecteurs PDF et image reprend les paquets vérifiés par empreinte de MAP. Ils sont servis localement. Les tests utilisent uniquement des objets synthétiques en mémoire dans Node. Aucun test ni jeu de données dans dist.

## Organisation

- src/main.ts relie les actions aux fonctionnalités.
- src/domain définit les types du budget, les calculs et les contrôles des sauvegardes.
- src/core gère les transactions, le stockage et les formats.
- src/features regroupe les écrans par usage. src/ui contient les composants communs.
- src/pwa et sw.js gèrent le rafraîchissement et le cache.
- Le contrôle automatique vérifie le typage strict, les dépendances, les tests et la compilation Vite.

## Limites du test

Pas de compte ni de synchronisation cloud. La clé non exportable reste dans IndexedDB sur le même profil que le budget. Quiconque accède à ce profil peut ouvrir MAP. Un effacement des données locales peut entraîner une perte définitive. Exporter le budget avant tout changement de navigateur. Les exports JSON sont en clair et excluent les documents. Le lien d’invitation local ne fonctionne pas sur un autre appareil.

La branche de sauvegarde conserve le code de la version précédente et son historique. Elle ne contient pas les modifications enregistrées dans le navigateur du téléphone. La bascule en production reste à valider après les essais manuels.
