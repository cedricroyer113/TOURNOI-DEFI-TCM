# Tests — maquette v0.13.0

Ces tests se font à la main sur téléphone, ou dans le navigateur en vue mobile (390×844).
Commence par **Profil → Réinitialiser les données de démo**. Le code de démo est **482915**.

Les tests marqués ✅ ont été passés automatiquement (Playwright) le 24/11/2026, sans erreur dans la console.

## Connexion (nouveau en v0.13)
1. ✅ Tape « luc », choisis Lucas Martin, tape `111111` : message « Code incorrect », champ vidé.
2. ✅ Tape `482915` : la connexion part seule au 6ᵉ chiffre et l'accueil s'affiche.
3. ✅ Déconnecte-toi, puis « Continuer avec Google » → `lucas.martin@gmail.com` : « Salut Lucas 👋 ».
4. ✅ « Continuer avec Google » → `famille.dubois@gmail.com` : message « Ce compte Google n'est relié à aucun joueur ».
5. ✅ Connecte-toi en Chloé. Va dans Profil → Relier mon compte Google → `chloe.lefevre@gmail.com`, puis déconnecte-toi et reconnecte-toi avec Google : ça marche.
6. Profil → Délier mon compte Google (2 appuis) : Google ne connecte plus Chloé.
7. Essaie de relier à Chloé un compte déjà relié à Lucas : refusé.
8. ✅ Changer mon code avec `123456` comme nouveau code : refusé (« trop facile »). Avec `730418` : accepté, et ce code connecte ensuite Chloé.
9. Changer mon code avec un code actuel faux : « Ton code actuel n'est pas bon ».
10. ✅ En admin, Joueurs → Ajouter un joueur : un code de 6 chiffres s'affiche une seule fois.
11. Admin, fiche d'un joueur → Nouveau code : l'ancien code ne marche plus.

## Classements
12. ✅ Classement : les puces des catégories et des classements généraux s'affichent. ★ marque les classements suivis.
13. ✅ Sélecteur de tournoi → « Tournoi Défi printemps 2026 » : les classements finaux archivés s'affichent.
14. Profil → Mes classements suivis : ajoute, retire et monte un classement. Le premier s'ouvre directement dans Classement.
15. Change de catégorie puis d'onglet plusieurs fois : jamais d'écran blanc.

## Défis et fair-play
16. ✅ Défis → Lancer → Ethan : « +2 » pour toi ET pour Ethan (2 catégories d'âge d'écart, 5 classements d'écart).
17. Défie une fille quand on est un garçon : bonus « genres différents » pour les deux joueurs.
18. Ajoute un défi de score « -15/15 », puis essaie d'en ajouter un deuxième : impossible (1 par match).
19. Roue : la flèche s'arrête sur le défi tiré.
20. Avec 2 bonus déjà atteints, un défi supplémentaire ne donne plus de point (« max 2 »).

## Matchs
21. Saisis un score, puis passe en adversaire (Jouer en tant que) : confirme ou conteste.
22. Un score non confirmé au bout de 24 h affiche « en retard », et l'admin peut le valider.

## Tournoi
23. Admin → Tournoi : modifie les dates. En dehors des dates, Défis affiche le blocage.
24. Admin → Nouveau tournoi : l'ancien est archivé avec ses classements, et les nouveaux classements partent de zéro.

## Animation flash
25. ✅ Profil → Animation flash → Tout cocher → Démarrer → Paire auto → gagnant → 6 → Valider : le match apparaît dans « Matchs de la séance ».
26. 🎲 tire un défi différent pour chacun des deux joueurs. Il n'y a pas de chrono.
27. Un seul toast à la fois, même en saisie rapide.

## PWA
28. Installe la maquette (Ajouter à l'écran d'accueil) : icône et écran de lancement verts.
