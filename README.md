# Clair • Budget du foyer

Application web installable, en français et en euros. Les exemples sont fictifs.

## Démarrer

Servez ce dossier avec `python3 -m http.server 8080`, puis ouvrez http://localhost:8080. Aucun outil de compilation requis. Pour une installation mobile, hébergez le dossier sur un site HTTPS de confiance, idéalement sur une origine dédiée. GitHub Pages peut servir la racine de la branche main. Sur iPhone, ouvrez le site dans Safari, choisissez Partager puis Sur l’écran d’accueil. Lancez l’application installée avant d’importer votre budget.

## Utilisation

- Dans Mes données, créez un budget vide ou importez une sauvegarde JSON de Clair. L’import remplace le budget local. Sauvegardez avant tout changement d’appareil ou de navigateur.
- Choisissez le mois dans la barre du haut. Dans Journal, ajoutez des revenus et dépenses ponctuels ou récurrents. Modifiez le tarif pour un mois ou pour la suite. Les changements programmés prennent le relais à leur date.
- Renseignez le réel après paiement. Le montant réel remplace le prévu pour ce mois seul. Le solde mensuel est une différence de flux, sans solde initial. Si vous saisissez le prélèvement complet d’une carte différée, classez ses achats en Détail inclus pour éviter un double compte.
- Prévisions affiche douze mois glissants. Historique conserve les modifications locales. L’annulation du dernier changement reste disponible pendant la session.
- Dans Projets, indiquez le coût, le montant déjà épargné, l’échéance et la marge mensuelle à préserver. Actualisez vous-même l’épargne. Les simulations répartissent le besoin entre le mois choisi et chaque échéance, cumulent les excédents et suggèrent jusqu’à 25 % de baisse par catégorie ajustable encore impayée. Ce seuil est une hypothèse. Vérifiez que tous les revenus et charges figurent au journal.

## Confidentialité et maintenance

Les données restent dans le stockage local du navigateur. Les sites partageant la même origine peuvent y accéder. Ni synchronisation ni chiffrement intégré. Gardez les exports privés et hors du dépôt. La suppression des données du site efface le budget. Le cache hors ligne contient uniquement les ressources statiques. Incrémentez la version du cache dans sw.js lors des mises à jour.

Exécutez les tests avec `node tests.cjs`. Les montants sont calculés en centimes. Icônes Lucide sous licence jointe.
