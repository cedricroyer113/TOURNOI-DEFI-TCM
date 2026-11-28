# Tournoi Défi TCM · v1.5.1

PWA du tournoi défi du Tennis Club de Montigny-lès-Cormeilles. Les données sont **partagées en temps réel** entre tous les téléphones grâce à Supabase. **Mise en service : voir `REPRISE.md`.**

## Installation

Prérequis : [Node.js](https://nodejs.org) 20 ou plus.

```bash
npm install
npm run dev        # maquette sur http://localhost:5173
```

Pour tester sur un téléphone, il doit être sur le même Wi-Fi que l'ordinateur. Ouvre sur le téléphone l'adresse « Network » affichée par `npm run dev` (ex. `http://192.168.1.20:5173`).

Pour une version de production locale :

```bash
npm run build      # vérifie le TypeScript puis génère dist/
npm run preview    # sert dist/ sur http://localhost:4173
```

## Connexion
- **Inscription :** sur l'écran de connexion, le joueur touche « Je m'inscris » et **choisit son code** à 6 chiffres. L'admin valide l'inscription dans Admin → Joueurs.
- **Connexion :** le joueur tape son prénom, se choisit dans la liste, puis tape son code. Il peut changer son code dans Profil.
- **Administrateur :** il gère le tournoi mais ne joue pas. Il n'apparaît ni dans les matchs ni dans les classements.
- **Disponibilités :** chaque joueur coche ses créneaux datés pour tout le tournoi dans Profil (avec une précision possible). Dans Défis → « Qui est dispo ? », on choisit le jour et le moment.
- **Je cherche un match :** une annonce pour aujourd'hui ou plus tard. Les joueurs dispos ce jour-là sont prévenus.
- **Notifications push :** dans Profil → Notifications. Il faut aussi déployer la fonction `push` (voir `REPRISE.md`).
- **Messages (💬) :** groupe « Tout le club », fil « Les admins », messages privés avec n'importe quel joueur. Les admins peuvent lire les conversations (modération).
- **Admins :** plusieurs comptes admin possibles (Admin → Joueurs → 🛡️ Administrateur). Ils sont alertés à chaque match créé ou validé.
- **Participants :** pour chaque tournoi, l'admin peut le réserver à certaines catégories (ex. jeunes) et/ou à un genre (ex. filles), dans Admin → Tournoi.
- Google (facultatif) : il faut d'abord l'activer (voir `REPRISE.md`).

## Règles du tournoi (résumé)

- **Catégories** : 10, 12, 14, 16, 18 ans et Adultes. Classements Filles, Hommes, Femmes, Général jeunes et Général adultes. Un jeune peut aussi apparaître au classement adultes.
- **Points** : victoire 3, défaite 1. On peut défier n'importe quel joueur.
- **Fair-play** : +1 par bonus, 2 au maximum par match. Chaque bonus compte pour **les deux joueurs**.

  | Bonus fair-play (+1) | Condition |
  |---|---|
  | Écart d'âge | ≥ 2 catégories, annulé si le plus jeune a un niveau égal ou supérieur |
  | Écart de niveau FFT | plus de 2 classements d'écart |
  | Genres différents | les deux joueurs ne sont pas du même genre |
  | Défi relevé | défi de jeu ou de score |

- **Formats** :
  - match d'1 h : le score à la fin de l'heure compte, et un point décisif départage en cas d'égalité ;
  - flash : jeu décisif en 7 ou en 10 points.
- **Défis** (2 au maximum par match, roue de tirage au sort) :
  - de jeu : 1 balle de service, couloirs, raquette 23 pouces, demi-terrain côté coup droit ;
  - de score, 1 par match : « -15/15 » et « 0/30 » ;
  - flash : sans bonus.
- **Score** : confirmé par l'adversaire sous 24 h, sinon c'est l'admin qui valide.
- **Tournois datés** : sur 2 ou 3 semaines, pas de défi en dehors des dates. Créer un nouveau tournoi sauvegarde tous les classements finaux sous son nom, et on peut les revoir dans Classement.
- **Animation flash** (admin) : choix des présents, paires automatiques, 🎲 un défi différent pour chacun des deux joueurs, saisie en deux appuis, matchs officiels tout de suite.

## Structure (sans dossiers)
Tous les fichiers sont à la racine du dépôt :
- les écrans : `Login`, `Home`, `Ranking`, `Challenges`, `Matches`, `Profile`, `Admin`, `Session` et `Messages` (.tsx) ;
- les composants : `Chrome`, `MatchCard`, `Challenge`, `Wheel`, `ArchiveView`, `Meta`, `Icons`, `Dispo` et `ui` (.tsx) ;
- la logique : `categories`, `levels`, `fairplay`, `rankingCalc`, `rules`, `tournament`, `code`, `format` et `dispo` (.ts) ;
- les données : `store.tsx` (état synchronisé avec Supabase) et `uiStore.tsx` (navigation, toast) ;
- la connexion : `config.ts` (adresse et clé publique Supabase, Google oui/non) et `supabase.ts` ;
- la base : `schema.sql`, à coller dans Supabase → SQL Editor ;
- les notifications : `sw.js` (service worker), `push.ts`, et `fonction-push.ts` (fonction Supabase à coller, exclue de la construction de l'appli).

Voir `TESTS.md` pour les tests, `REPRISE.md` pour reprendre le projet et `CHANGELOG.md` pour l'historique.
