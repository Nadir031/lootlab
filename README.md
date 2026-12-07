# LootLab : hub communautaire Fortnite (EN / AR)

Site communautaire bilingue anglais / arabe (l'arabe passe automatiquement de droite à gauche).
Identité visuelle violet et jaune, inspirée de la *structure* des sites de données Fortnite, sans en reprendre logo ni mise en page.

## Sections
- **Accueil** : compte à rebours de fin de saison (anneau « tempête » qui se referme), minuteur de renouvellement de la boutique (00:00 UTC), aperçu boutique, nouveautés, actualités.
- **Boutique du jour** : toutes les offres (cosmétiques, Jam Tracks, voitures, instruments), groupées par section, recherche, filtre par type, tri par prix, fiche détaillée de chaque objet.
- **Cosmétiques** : 7 catégories (Battle Royale, Jam Tracks, instruments, voitures, styles LEGO, kits LEGO, Fall Guys), recherche, filtres type / rareté, tri, pagination, badge « En boutique » sur les objets vendus aujourd'hui.
- **Liste de souhaits** : étoile sur chaque objet, enregistrée dans le navigateur ; l'accueil prévient quand un objet de la liste est en boutique.
- **Actualités**, **Carte** (avec ou sans noms, liste des lieux), **Statistiques joueur** (nécessite une clé API).

## Données
API publique [fortnite-api.com](https://fortnite-api.com) : boutique, cosmétiques, actualités et carte ne demandent **aucune clé**
et sont chargés dans la langue choisie (`language=en` ou `language=ar`).
Seules les statistiques joueur exigent une clé gratuite, à créer sur [dash.fortnite-api.com](https://dash.fortnite-api.com).

## Lancer en local
```bash
cp .env.example .env        # puis collez votre clé : FORTNITE_API_KEY=xxxx
node server.js              # Node 18+ ; ouvre http://localhost:8080
```
La clé reste côté serveur (`server.js` sert de proxy pour `/api/stats`) : elle n'apparaît jamais dans le code ni dans le navigateur.
`config.js` et `.env` sont ignorés par git.

## Réglages (`config.js`)
- `seasonStart` / `seasonEnd` : Epic ne publie pas la date de fin dans l'API. La saison actuelle (Chapitre 8, Saison 1) a commencé le 6 décembre 2026 ; la date de fin est une **estimation** (`seasonEndConfirmed: false` affiche la mention « date estimée »). Mettez-la à jour dès l'annonce officielle.
- `appName`, `seasonName` : textes affichés en anglais et en arabe.
- `apiKey` : à laisser vide en production (préférez la variable d'environnement).

## Fichiers
`index.html`, `styles.css`, `app.js` (logique), `i18n.js` (traductions EN/AR), `config.example.js`, `server.js`, `.env.example`.

Site de fans, non affilié à Epic Games.

## API Fortnite disponibles (vérifié le 6 décembre 2026)
| API | Ce qu'elle apporte | Clé |
|---|---|---|
| [fortnite-api.com](https://fortnite-api.com) | Boutique, cosmétiques (toutes catégories), actualités, carte, stats joueur | Gratuite, seulement pour les stats ([dash.fortnite-api.com](https://dash.fortnite-api.com)), format UUID |
| [fortniteapi.io](https://fortniteapi.io) | Objets à venir, défis, récompenses du passe de combat, tournois, armes, îles créatives | Gratuite sur leur tableau de bord, en-tête `Authorization` |
| [Fortnite Data API d'Epic](https://dev.epicgames.com/documentation/fortnite/using-fortnite-data-api-in-fortnite) | Statistiques des îles (joueurs, temps de jeu, rétention) | Aucune |
| Fortnite Tracker (TRN) | Stats et classements | Service en fin de vie, inscriptions incertaines |

**Missions V-Bucks de Sauver le monde :** aucune API publique. Les sites spécialisés (PennyDB, V-Bucks Daily, FortniteDB) lisent les services d'Epic avec leurs propres comptes ; la page « Sauver le monde » renvoie vers eux.

## Missions Sauver le monde
`server.js` expose `/api/stw` : il lit la page publique [Free the V-Bucks · Timed Missions](https://freethevbucks.com/timed-missions/) (robots.txt l'autorise, pas d'API officielle), la transforme en JSON avec `stw-parse.js`, et la garde en mémoire jusqu'au reset quotidien de 00:00 UTC (01:00 en France l'hiver, 02:00 l'été) + 2 minutes. La page « Sauver le monde » se recharge seule après le reset et cite la source.
