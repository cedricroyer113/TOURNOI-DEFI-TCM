# Fichier de reprise — Tournoi Défi TCM

**État au 28/11/2026 : v1.5.1, vraie application branchée sur Supabase** (projet `tywkhnlltdbhwtqokuzg`). Version « sans dossiers » : tous les fichiers sont à la racine.

## Mise en service
1. Dans Supabase, ouvre **SQL Editor → New query**, colle tout `schema.sql`, puis clique sur **Run**. Le message « Base Tournoi Défi TCM prête ✅ » doit s'afficher.
2. Dans Supabase, va dans **Authentication → Sign In / Providers**. Désactive **« Allow new users to sign up »** : seuls les comptes créés par l'admin pourront entrer.
3. Mets le code sur GitHub (dépôt vide → **Add file → Upload files** → sélectionne **tous les fichiers** avec Ctrl+A → glisse-les → **Commit changes**), puis sur Vercel : **Add New → Project**, choisis le dépôt, puis **Deploy**. Vite est détecté tout seul, et aucune variable n'est nécessaire.
4. Ouvre l'adresse Vercel. À la première ouverture, crée le compte administrateur en choisissant ton code. Les joueurs s'inscrivent ensuite avec « Je m'inscris », et tu valides leur inscription dans Profil → Espace administrateur → Joueurs.
5. Dans Supabase, va dans **Authentication → URL Configuration** et mets l'adresse Vercel dans **Site URL**.

## Notifications push (v1.3)
1. Lance `schema.sql` (SQL Editor → Run). Il contient les clés VAPID, la table `push_subscriptions` et les déclencheurs `pg_net`.
2. Déploie la fonction : dans Supabase, va dans **Edge Functions → Deploy a new function → Via Editor**. Nomme-la **push**, colle tout `fonction-push.ts`, puis clique sur **Deploy function**.
3. Comment ça marche : chaque ligne insérée dans `notifications` ou `messages` déclenche un appel (`pg_net`) à la fonction `push`. Celle-ci lit `push_payload` avec la clé service et envoie le push (`web-push`). Un même élément n'est jamais envoyé deux fois (`tcm_private.push_sent`). Les abonnements morts (404 ou 410) sont supprimés.
4. Pour changer les clés VAPID, modifie `tcm_private.push_config` et `VAPID_PUBLIC_KEY` dans `config.ts`. Les joueurs devront alors réactiver les notifications.

## Activer Google (plus tard, facultatif)
1. Dans Google Cloud Console, crée un identifiant OAuth de type « Application Web ». En URI de redirection autorisé, mets `https://tywkhnlltdbhwtqokuzg.supabase.co/auth/v1/callback`.
2. Dans Supabase, ouvre **Authentication → Sign In / Providers → Google**. Colle l'ID client et le secret, puis active le provider.
3. Dans Supabase, active **Allow manual linking** (Authentication → Sign In / Providers) et ajoute l'adresse Vercel dans **Redirect URLs**.
4. Dans `config.ts`, mets `GOOGLE_ENABLED = true`, puis renvoie le code sur GitHub.

## Architecture des données
- Chaque table contient une ligne par élément : `{ id, data jsonb }`. Les tables sont : players (plus les colonnes `auth_user_id` et `is_admin`), challenges, matches, notifications, announcements, archives, flash_sessions et config (une seule ligne : réglages et catégories).
- Dans l'appli, le reducer (`store.tsx`) calcule le nouvel état. La fonction `push()` envoie ensuite à la base seulement les différences.
- Le temps réel fonctionne ainsi : dès qu'une table change, chaque téléphone recharge les données. Le rechargement se fait aussi quand on revient dans l'appli.
- Fonctions SQL :
  - `login_search` ;
  - `setup_needed` / `setup_admin` (code choisi) ;
  - `public_categories` / `register_player` (inscription, en attente) ;
  - `admin_approve` / `admin_reject` ;
  - `admin_create_player` (code choisi) ;
  - `admin_set_code`.
- Table `messages` (from_id, to_id ou channel, body, read_at).
  - Salons : `club`, `staff` (entre admins) et `admins:<joueur>`.
  - `can_message` : message direct entre deux joueurs validés. `can_use_channel` : accès aux salons. L'admin lit tout.
  - Le destinataire d'un message direct peut seulement le marquer « lu ».
  - `channel_reads` : dernier passage et sourdine, par joueur et par salon.
- Alertes admin : le déclencheur `match_alert` sur `matches` (création, puis passage à « validated ») appelle `tcm_private.notify(..., 'admin_match')` pour chaque admin, sauf l'auteur. Le push suit automatiquement.
- Disponibilités : `players.data.availability.dates`, au format `{ "AAAA-MM-JJ|moment": "précision" }`, plus `note`. Recherches de match : `players.data.lookingFor`. Le joueur peut modifier les deux (`players_guard`).
- Colonne `players.approved` : false tant que l'admin n'a pas validé. Un joueur en attente ne voit que sa propre fiche.
- L'admin ne joue pas : `isPlayable()` exclut les admins et les joueurs en attente.
- Garde-fous SQL : `players_guard` et `matches_guard`.
- Identifiant technique d'un joueur : `<id>@joueurs.tcm-defi.fr`, avec le code comme mot de passe.

## Limites connues
- Sur Supabase, les essais de connexion sont limités par adresse IP. Il n'y a pas encore de blocage par joueur après plusieurs codes faux.
- Les notifications push arriveront plus tard (phase 8). En attendant, la cloche de l'appli fonctionne.
- Si deux personnes modifient exactement la même chose à la même seconde, c'est la dernière modification qui gagne.

## Pour reprendre
1. Dézippe le dossier, puis lance `npm install && npm run dev`.
2. Lis `README.md` (règles) et `CHANGELOG.md` (historique des décisions).
3. Garde une copie du zip : c'est la seule source du code.

## Techno
- React 18, TypeScript strict, Vite 5, Tailwind 3 (couleurs court/ball/ink/mist), framer-motion 11, polices Barlow.
- L'état est géré par `useReducer` (`store.tsx`) et synchronisé avec Supabase.

## Pièges connus (à ne pas réintroduire)
- Ne pas utiliser `AnimatePresence mode="wait"` sur les écrans : il provoquait un écran blanc. Les écrans gardent seulement un fondu d'entrée.
- Pas de `confirm()` natif : utiliser `ConfirmButton`, qui demande deux appuis.
- La roue garde une copie figée des segments pendant le tirage, sinon la flèche ne pointe pas le bon défi.
- Un seul toast à la fois.

## Décisions validées par le club
- Points : victoire 3, défaite 1. Fair-play +1 par bonus, 2 au maximum par match, pour les deux joueurs.
- Bonus fair-play :
  - âge : ≥ 2 catégories d'écart, annulé si le plus jeune a un niveau égal ou supérieur ;
  - niveau : plus de 2 classements FFT d'écart ;
  - genre : genres différents ;
  - défi : défi de jeu ou de score relevé.
- Défis :
  - « -15/15 » (et non 0/15) et « 0/30 », 1 défi de score par match ;
  - les défis flash ne donnent pas de bonus.
- Score : confirmation sous 24 h, sinon l'admin valide.
- Tournois datés, avec archive de tous les classements finaux sous le nom du tournoi.
- **Comptes** :
  - code à 6 chiffres pour tout le monde (créé par l'admin, affiché une fois, modifiable par le joueur, codes trop simples refusés) ;
  - **Google en option**, relié depuis le profil ;
  - pas de lien d'invitation (jugé trop compliqué).

## Phases suivantes (cahier des charges)
3 défis et matchs réels · 4 classements calculés côté serveur · 5 admin · 6 PWA hors ligne · 7 déploiement Vercel · 8 notifications Web Push · 9 tests et mise en production.

## Idée en attente
- Palmarès par joueur : ses places finales dans chaque tournoi archivé (proposée, pas encore validée).
