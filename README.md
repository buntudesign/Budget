# MAP by Buntu • Budget du foyer

Application web installable, en français et en euros. L’ouverture exige une clé privée distincte du dépôt. Le fichier budget.enc contient uniquement des données chiffrées.

## Démarrer

Servez ce dossier avec `python3 -m http.server 8080`, puis ouvrez http://localhost:8080. Aucun outil de compilation requis. Pour une installation mobile, hébergez le dossier sur un site HTTPS de confiance, idéalement sur une origine dédiée. GitHub Pages peut servir la racine de la branche main. Sur iPhone, ouvrez le site dans Safari, choisissez Partager puis Sur l’écran d’accueil. Lancez l’application installée puis choisissez le fichier de clé ou collez son contenu. La clé est demandée à chaque réouverture.

## Utilisation

- Dans Mes données, créez un budget vide ou importez une sauvegarde JSON de Clair. L’import remplace le budget local. Sauvegardez avant tout changement d’appareil ou de navigateur.
- Choisissez le mois dans la barre du haut. Dans Journal, ajoutez des revenus et dépenses ponctuels ou récurrents. Modifiez le tarif pour un mois ou pour la suite. Les changements programmés prennent le relais à leur date.
- Renseignez le réel après paiement. Le montant réel remplace le prévu pour ce mois seul. Le solde mensuel est une différence de flux, sans solde initial. Si vous saisissez le prélèvement complet d’une carte différée, classez ses achats en Détail inclus pour éviter un double compte.
- Prévisions affiche douze mois glissants. Historique conserve les modifications locales. L’annulation du dernier changement reste disponible pendant la session.
- Dans Projets, indiquez le coût, le montant déjà épargné, l’échéance et la marge mensuelle à préserver. Actualisez vous-même l’épargne. Les simulations répartissent le besoin entre le mois choisi et chaque échéance, cumulent les excédents et suggèrent jusqu’à 25 % de baisse par catégorie ajustable encore impayée. Ce seuil est une hypothèse. Vérifiez que tous les revenus et charges figurent au journal.

## Confidentialité et maintenance

La copie initiale et les modifications locales sont chiffrées par AES-GCM avec une clé aléatoire de 256 bits. Les modifications restent sur cet appareil et ne sont pas synchronisées. Utilisez uniquement un hébergement de confiance. Quiconque possède la clé peut lire la copie initiale, y compris les versions conservées par Git. Les sauvegardes JSON sont en clair. Gardez les exports privés et hors du dépôt. La suppression des données du site efface le budget. Le cache hors ligne contient uniquement les ressources statiques. Incrémentez la version du cache dans sw.js lors des mises à jour.

## Architecture

Le navigateur charge les modules JavaScript directement depuis `src/main.js`. Aucun paquet npm n’est nécessaire en production.

- `src/domain` regroupe les calculs, la validation et les règles de lecture des documents. Cette couche ignore le navigateur et le stockage.
- `src/core` gère les formats, l’état, le chiffrement et les transactions.
- `src/ui` fournit les composants, la navigation et le registre des vues.
- `src/features` rassemble les écrans et leurs styles par fonctionnalité.
- `src/pwa` gère le geste de rafraîchissement et la mise à jour. Le service worker reste à la racine pour couvrir toute l’application.

Avant publication, exécutez `node scripts/architecture-check.mjs`, puis `node tests.cjs` sous Node 24. Ces contrôles s’exécutent aussi dans GitHub Actions. Modifiez la fonctionnalité concernée directement. Lors de l’ajout ou du retrait d’un module, mettez à jour la liste des ressources dans `sw.js`, puis vérifiez les modes privé, vide et hors connexion.

Les tests utilisent des données fictives. Les montants sont calculés en centimes. Icônes Lucide sous licence jointe.
