# Historique des versions

## v1.5.1 — 28/11/2026
- **Remise à zéro du tournoi** (Admin → Tournoi) :
  - efface tous les matchs (1 h et animations), tous les défis, les séances d'animation et les annonces « je cherche un match » ;
  - tous les classements repartent de 0 ;
  - les joueurs, leurs codes, les réglages, les messages et les tournois sauvegardés sont conservés ;
  - il faut confirmer en 2 appuis. Rien n'est sauvegardé : pour garder les classements finaux, utilise plutôt « Créer un nouveau tournoi ».
- Pas de changement de la base Supabase par rapport à la v1.5.

## v1.5.0 — 28/11/2026
- **Connexion :**
  - on retrouve un joueur en tapant prénom et/ou nom, dans n'importe quel ordre, sans tenir compte des accents ni des tirets ;
  - les admins sont toujours trouvables, et un admin ne peut plus se désactiver ni se retirer ses droits ;
  - les commandes lancées depuis le SQL Editor de Supabase ne sont plus bloquées par les garde-fous.
- **Agenda :**
  - l'onglet Matchs → Agenda (ex-« Calendrier ») affiche la liste des prochains matchs du club ;
  - l'accueil a une section « 📅 Agenda du club », et l'admin arrive directement sur l'agenda ;
  - sur un match programmé, les boutons « 📅 Google Agenda » et « iPhone / autre agenda » l'ajoutent à l'agenda du téléphone, avec un rappel 2 h avant.
- **Alerte aux admins** (appli + téléphone) dès qu'un match est **programmé** ou **reprogrammé**, avec les noms des joueurs, le jour, l'heure et le lieu.
- **Défis de jeu et de score : uniquement pour le joueur le plus fort.**
  - Le plus fort est celui qui a le meilleur niveau FFT. À défaut, celui qui a le plus de points au classement du tournoi, puis la catégorie d'âge la plus âgée.
  - La fenêtre du défi indique qui relève et pourquoi (ex. « niveau 15/4 contre 30/1 »). En cas d'égalité parfaite, les joueurs choisissent.
  - Les défis flash ne changent pas.
- **Défis toujours en match d'1 h :**
  - « Lancer un défi » ne propose plus les tie-breaks flash (TB7 / TB10), qui sont réservés aux animations flash ;
  - le score à la fin de l'heure compte. En cas d'égalité, la saisie du score affiche « Qui a gagné le point décisif ? » et ajoute un jeu au gagnant (ex. 5-5 → 6-5).
- **Option du tournoi « défaite serrée »** (Admin → Tournoi), désactivée par défaut :
  - quand l'admin la coche, un perdant avec 2 jeux d'écart ou moins marque 2 pts au lieu de 1 ;
  - l'écart et les points sont réglables ;
  - les classements sont recalculés aussitôt, et la règle s'affiche dans « Comment gagner des points ».
- **Animations flash programmées :**
  - l'admin programme la date, l'heure, le lieu et un message (Animation flash → « Programmer une nouvelle animation ») ;
  - les joueurs du tournoi reçoivent une notification, et l'accueil affiche une carte « ✅ Je viens / ❌ Je ne viens pas » ;
  - l'animation apparaît dans l'agenda (liste et calendrier), avec le nombre de présents ;
  - l'admin voit les présents, les absents et ceux qui n'ont pas répondu ; il peut modifier l'animation (joueurs prévenus si la date change) ou l'annuler (les inscrits sont prévenus) ;
  - « Démarrer avec les N présents » lance la séance avec ceux qui ont confirmé.
- **Remise à zéro des animations** (Admin → Tournoi) : supprime tous les matchs saisis en animation flash, donc leurs points, ainsi que l'historique des séances. Les matchs d'1 h ne sont pas touchés. Il faut confirmer en 2 appuis.
- **Terrain :** chaque match affiche « 🎾 Terrain : non réservé ». Un des deux joueurs coche « J'ai réservé », et le match devient « Terrain réservé par … ». L'adversaire est prévenu.

## v1.4.0 — 28/11/2026
- **Plusieurs administrateurs :**
  - Admin → Joueurs → bouton « 🛡️ Administrateur » pour créer un autre compte admin (avec le code qu'il a choisi) ;
  - les admins sont listés à part ;
  - un admin ne peut pas se retirer ses propres droits ni se désactiver lui-même.
- **Messagerie complète :**
  - 👥 **Tout le club** : salon commun à tous les joueurs et aux admins ;
  - 🛡️ **Les admins** : chaque joueur a un fil avec l'ensemble des admins, et tous les admins y répondent. Les admins ont aussi un salon **Entre admins** ;
  - 💬 **Messages privés** avec n'importe quel joueur (bouton « Écrire à… » avec recherche) ;
  - sourdine par groupe (🔕 : plus de notification téléphone pour ce groupe) ;
  - compteur de non-lus par conversation ;
  - modération : les admins voient aussi les messages privés entre joueurs et peuvent supprimer un message.
- **Alerte aux admins**, dans l'appli et sur le téléphone, dès qu'un match est créé (défi accepté) ou validé (avec le score). Les matchs saisis pendant une animation flash ne déclenchent pas d'alerte.
- Base `schema.sql` v1.4 : colonne `messages.channel`, table `channel_reads`, déclencheur `match_alert`. Le script se relance sans perte, et les anciens messages sont gardés.

## v1.3.0 — 28/11/2026
- **Disponibilités datées sur toute la durée du tournoi :**
  - chaque jour restant × matin / après-midi / soir ;
  - précision par créneau (bouton ✎, ex. « après 18 h ») en plus de la précision générale ;
  - bouton « Répéter ma 1re semaine sur tout le tournoi ».
  - Les anciennes dispos « par semaine » de la v1.2 sont converties automatiquement.
- **« Qui est dispo ? »** dans Défis : choix du jour (aujourd'hui, demain, ou n'importe quel jour du tournoi) et du moment (matin, après-midi, soir).
- **« Je cherche un match » :**
  - un joueur publie une annonce pour aujourd'hui ou plus tard (jour, moment, précision) ;
  - l'annonce s'affiche sur l'accueil et dans Défis avec un bouton « Défier » ;
  - les joueurs dispos ce jour-là reçoivent une notification. Les annonces passées disparaissent toutes seules.
- **Notifications push sur le téléphone :**
  - défis, dates, scores, litiges, annonces, recherches de match et messages arrivent même appli fermée ;
  - toucher la notification ouvre directement le bon écran ;
  - activation dans Profil → Notifications, ou par le bandeau de l'accueil ;
  - sur iPhone, l'appli doit d'abord être ajoutée à l'écran d'accueil (iOS 16.4 ou plus récent).
- **Dans l'appli :** un petit message s'affiche dès qu'une notification ou un message arrive.
- Nouveaux fichiers :
  - `sw.js` : service worker ;
  - `push.ts` : abonnement ;
  - `fonction-push.ts` : fonction Supabase à coller ;
  - `Looking.tsx` : recherche de match.
- Base `schema.sql` v1.3 : table `push_subscriptions`, envoi automatique via `pg_net` et la fonction `push`. Le script se relance sans perte.

## v1.2.0 — 27/11/2026
- **L'admin n'apparaît plus du tout dans la liste des joueurs à défier.** Le message de démo « 🧪 » oublié dans Défis → Envoyés est retiré.
- **Disponibilités :**
  - dans Profil → Mes disponibilités, chaque joueur touche ses créneaux habituels (7 jours × matin / après-midi / soir) et peut ajouter une précision ;
  - dans Défis → Lancer, le bouton « Voir qui est dispo aujourd'hui » filtre la liste, et chaque joueur affiche « 🟢 Dispo aujourd'hui : soir » ou les créneaux communs ;
  - la fiche d'un joueur montre sa grille, avec les créneaux communs en jaune.
- **Messagerie :**
  - icône 💬 en haut, avec le nombre de messages non lus ;
  - conversations privées, avec « lu » quand le message a été lu ;
  - bouton « Envoyer un message » sur la fiche d'un joueur ;
  - sécurité (adultes et mineurs dans le même club) : on peut toujours écrire à l'admin, mais entre joueurs, il faut un défi entre eux. L'admin peut lire toutes les conversations (section Modération) et supprimer un message. Les joueurs en sont informés dans chaque conversation.
- Base : `schema.sql` v1.2 (table `messages`, disponibilités autorisées dans la fiche joueur). Il se relance par-dessus la v1.0 ou la v1.1.

## v1.1.0 — 27/11/2026
- **Inscription par le joueur lui-même :**
  - sur l'écran de connexion, « Je m'inscris » demande le prénom, le nom, le genre et la catégorie ;
  - le joueur **choisit son propre code** à 6 chiffres. Les codes trop simples sont refusés ;
  - l'écran « Inscription envoyée » s'affiche jusqu'à la validation, puis l'appli s'ouvre toute seule.
- **L'admin valide les inscriptions :**
  - une notification et un bandeau sur l'accueil l'avertissent ;
  - il valide ou refuse dans Admin → Joueurs. Un refus supprime le compte ;
  - tant qu'un joueur n'est pas validé, il ne voit rien et ne peut rien faire.
- **Codes personnels partout :**
  - premier admin : il choisit son code ;
  - ajout d'un joueur par l'admin : l'admin tape le code choisi par le joueur ;
  - code oublié : l'admin tape le nouveau code choisi par le joueur ;
  - plus aucun code n'est créé automatiquement.
- **L'administrateur ne joue pas :**
  - il n'apparaît dans aucun classement ;
  - on ne peut pas le défier, et il ne peut défier personne ;
  - son accueil affiche un tableau de bord (joueurs, matchs, scores en attente, litiges).
- **Participants du tournoi** (Admin → Tournoi) :
  - l'admin choisit qui joue : des catégories d'âge et/ou un genre. Raccourcis : tout le monde, jeunes, filles, adultes ;
  - les autres joueurs gardent leur compte, mais ne figurent pas dans les classements et ne peuvent ni défier ni être défiés. Un message les prévient sur leur accueil ;
  - les participants sont notés dans les tournois sauvegardés.
- **Ajout d'un défi** (Admin → Règles) : grande zone de texte (120 caractères) et gros boutons Jeu / Score / Flash. Avant, le champ était trop petit pour voir ce qu'on écrivait.
- Base : le script `schema.sql` v1.1 se relance par-dessus la v1.0, sans perte de données.

## v1.0.1 — 27/11/2026 — version « sans dossiers »
- Tous les fichiers sont à la racine du dépôt, sans aucun dossier. On peut donc tout envoyer d'un coup sur GitHub (Add file → Upload files).
- Fichiers renommés pour éviter les doublons :
  - `store/ui.tsx` devient `uiStore.tsx` ;
  - `lib/ranking.ts` devient `rankingCalc.ts`.
- Branchement sur le nouveau projet Supabase `tywkhnlltdbhwtqokuzg`.

## v1.0.0 — 27/11/2026 — vraie application (Supabase)
- Plus de données de démo :
  - toutes les données sont dans la base Supabase, partagées entre tous les téléphones et mises à jour en temps réel ;
  - les boutons « 🧪 Démo », « Jouer en tant que » et « Réinitialiser » sont retirés.
- Vrais comptes :
  - code à 6 chiffres = mot de passe Supabase. La base le génère et l'affiche une seule fois ; il n'est jamais stocké en clair ;
  - première ouverture : création du compte administrateur ;
  - recherche du nom à la connexion : seulement le prénom et l'initiale du nom, avec 2 lettres minimum.
- Sécurité (RLS) :
  - un joueur ne modifie que ses défis et matchs ;
  - il ne peut pas valider son propre score ;
  - il ne peut pas toucher à un match validé, aux règles, aux annonces ni aux fiches des autres.
- Google : prêt, mais désactivé tant qu'il n'est pas configuré (`GOOGLE_ENABLED` dans `src/config.ts`).
- Fichier `supabase/schema.sql` : il crée toute la base en une fois.

## v0.13.0 — 24/11/2026
- **Connexion** :
  - code à 6 chiffres pour tout le monde, avec connexion automatique au 6ᵉ chiffre et clavier numérique sur téléphone ;
  - Google en option : « Continuer avec Google » sur l'écran de connexion, à relier ou délier dans **Profil → Compte Google**. Un compte Google non relié est refusé avec une explication ;
  - un compte Google ne peut être relié qu'à un seul joueur.
- **Codes** : l'admin génère des codes de 6 chiffres (affichés une seule fois). Les codes trop simples (111111, 123456, 654321…) sont refusés.
- **Admin** :
  - la fiche joueur indique le compte Google relié ;
  - la vue d'ensemble compte les comptes Google reliés.
- Code source reconstruit à l'identique de la v0.12 à partir de l'historique, après la perte du dossier.

## v0.12.0
- Comptes créés par l'admin avec un code généré (montré une fois). Le joueur se connecte avec son nom et son code, et peut changer son code dans Profil.

## v0.11.0
- **Tournois datés** (2 à 3 semaines) : pas de défi en dehors des dates.
- **Nouveau tournoi** : il archive tous les classements finaux sous le nom du tournoi.
- Les tournois passés se consultent dans Classement (sélecteur de tournoi).

## v0.10.0
- Animation flash :
  - 🎲 propose un défi différent pour chacun des deux joueurs ;
  - pas de chrono ;
  - un seul toast à la fois.

## v0.9.0
- **Animation flash** (1 h 30) en saisie rapide :
  - présents, paires automatiques ;
  - choix du gagnant puis des points du perdant ;
  - matchs officiels immédiatement.

## v0.8.0
- Bonus fair-play pour **les deux joueurs** (âge, niveau, genre). On dit « genre » au lieu de « sexe ».

## v0.7.0
- +1 fair-play si plus de 2 classements FFT d'écart.

## v0.6.0
- Niveau de jeu FFT par joueur, saisi par l'admin.
- Le bonus d'âge est annulé si le plus jeune a un niveau égal ou supérieur.

## v0.5.0
- Classements suivis (★) avec un ordre réglable.
- « Adultes » devient « Hommes » pour le classement masculin adulte.

## v0.4.0
- Roue de tirage au sort des défis.
- Défis flash sans bonus.

## v0.3.0
- Défis de score « -15/15 » (et non « 0/15 ») et « 0/30 », 1 par match.
- Confirmation du score sous 24 h.
- Classement général adultes séparé, avec l'option pour un jeune de jouer au classement adultes.

## v0.2.0
- Catégories 10/12/14/16/18 ans, Adultes, Filles et Femmes.
- Points : victoire 3, défaite 1, plus les bonus fair-play.
- Défis de jeu ; formats match d'1 h et flash.

## v0.1.0
- Première maquette :
  - accueil, classement, défis, matchs, profil, admin ;
  - notifications simulées, PWA.
