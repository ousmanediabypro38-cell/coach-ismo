// Contenu de la formation BF jeunes 2026-2027 : vidéos Drive, protocoles du formateur, conseils du stage 1x1.
(function () {
  const V = id => "https://drive.google.com/file/d/" + id + "/view?usp=drivesdk";
  const G3 = "Vidéos du stage BF (dossier Vidéos)", G1 = "1 contre 1 — coach espagnol", G2 = "Jeu rapide — coach Ferran";
  const v = (g, title, id, mb) => ({ g, title, url: V(id), mb });
  const VIDEOS = [
    v(G3, "Vidéo 62 (WhatsApp du 30/11)", "1eKcwrAwxEbzdY7_YWWceSBHAe87CPwlE", 10),
    v(G3, "Vidéo 63 (WhatsApp du 30/11)", "17izTFG14YI-y5ZOd5yAuJ-Wg1TCSN08h", 12),
    v(G3, "Vidéo 64 (WhatsApp du 30/11)", "1HSIqIQRRbfdpPnloxgpbCib18USO63Hn", 22),
    v(G3, "Vidéo 65 (WhatsApp du 30/11)", "1ks89bIBGJgQ7WtQcX4GkU36vFRBYNWmc", 41),
    v(G3, "Vidéo 66 (WhatsApp du 30/11)", "1vwTeK0B9HHrqLR4hB0sEZQCjUPck3aqT", 49),
    v(G3, "Vidéo 67 (WhatsApp du 30/11)", "1mQn9WWE1XaI2EYd_YjKTZtSG6GyvXsIo", 54),
    v(G3, "Vidéo 68 (WhatsApp du 30/11)", "1WxkAexbDHYDfprOETrnYKvGiUtQCWwcr", 33),
    v(G3, "Vidéo 69 (WhatsApp du 30/11)", "11EUYZc2IhLe0zS4nQoOspEZhxSwc-MGX", 82),
    v(G3, "Vidéo 70 (WhatsApp du 30/11)", "1Lvf2AWMMGNLAO7bM0TwLaYjSxhQwV6C4", 59),
    v(G3, "Vidéo 71 (WhatsApp du 30/11)", "1x88gjJyjkTjGwKZTZY6_hVi3etTFSSLm", 111),
    v(G3, "Vidéo 72 (WhatsApp du 30/11)", "1B-yahSwNhz20uFZ7827en0GV9eHQB4xJ", 66),
    v(G3, "Vidéo 73 (WhatsApp du 30/11)", "1A7_QjB27ViiNjwYCGfGy7yhBSOqc3tPe", 135),
    v(G3, "Vidéo 74 (WhatsApp du 30/11)", "1GBRHcRx7L1qZHzbqyYLl9MCF6UZGp1B5", 109),
    v(G3, "Vidéo 75 (WhatsApp du 30/11)", "1niYgwP7Ff3zeG8ePVz7KAawY_TmYn28Z", 117),
    v(G3, "Vidéo 76 (WhatsApp du 30/11)", "14Gwif4SXHMfHtamFO9QT2-xQvIs8xpEk", 184),
    v(G1, "01 · Introduction", "1mFmXp-ZxZkPiyXNlQSk_jj7LK7t-wU21", 340),
    v(G1, "02 · EX1 — Échauffement défensif en slalom avec ballon", "1WFC5sv_04muvGO68jI2OGqpIw_-9A52R", 211),
    v(G1, "03 · EX2 — Démarquage et réception", "1AHVch-uUG1eVHAYUKpKqaB3rWLPS5ugm", 448),
    v(G1, "04 · EX3 — Défenseur sur un plot avec ballon", "1BamLXk1hljJQv4afDCrpruDWXl1ugh6P", 669),
    v(G1, "05 · EX4 — Double menace à deux ballons", "1qK2kwfKlOLjK0LB96YzKrr9IGW0NwIRX", 163),
    v(G1, "06 · EX5 — Récupération de balle et départ en 1x1", "1dLyBvEjp_-9sNSixVtWSu3fMpQGolzsZ", 301),
    v(G1, "07 · EX6 — Trajets croisés, double changement de main et tir", "1ztwMC7dEZIKrTGP4w0Ef4cJiQ0-VRwKs", 98),
    v(G1, "08 · EX7 — 1x1 avec plot en main sur course", "1RBIQqhpsZu84edszfRRL7_89TVSJOEGQ", 356),
    v(G1, "09 · EX8 — Protection de balle dans le carré", "155WHg4hqJQnjq5lToMgyWocLg50Tn38r", 109),
    v(G1, "10 · EX9 — Lecture d'intervalle : 3 pts, lay-up ou axe (portes)", "1OsyqAFHW1agU1ayGZ5aiYjF_9iVzqzNQ", 199),
    v(G1, "11 · EX10 — Décalage du porteur et orientation du défenseur", "1EbxCSWzGsI3Inpfhv0CUORfwDB2EBOHh", 99),
    v(G1, "12 · EX11 — 2 changements de main, 2 dribbles max hors porte", "1tjinDPtU2De3Zn7uunyc6ZEuusngOeM5", 112),
    v(G1, "13 · Conclusion", "1NSSetNgX8ZaZnlkZSs96Ko95XnJQc78r", 124),
    v(G2, "Intervention Ferran (1)", "1ytBFEn-mS3HC7Eahk0JAQPog1U5OJyG9", 2402),
    v(G2, "Intervention Ferran (2)", "19HeJf0uRJFKMTYd6H60Tztac1QSlNSU5", 1939),
    v(G2, "Clip du 29/09 à 16h49", "15STNXe4g5Ca8OqhPty-6ZgoSmQJGctXx", 15),
    v(G2, "Clip du 29/09 à 16h52", "1ZgyG4jLrHXwUpos_HsKyMd3BGUiy24sr", 80),
    v(G2, "Clip du 29/09 à 16h54", "14djDqCArerM4XRXq8bdsQ5yBIyF--g4o", 159),
    v(G2, "Clip du 29/09 à 16h58", "11D6hhVHu22g0Oft3BI-YXhVctO1j9ome", 105),
    v(G2, "Clip du 29/09 à 17h05", "1A0iA182c23ZzY852rLDoEEceCVNjuYbP", 208),
    v(G2, "Clip du 30/09 à 14h19", "11aQI5ar76MP4NAzGacomWTRwOhm4R-qj", 13),
    v(G2, "Clip du 30/09 à 14h22", "1CQEEsB-UCPNZH2-W4pzLX_IOFRl1CuCf", 26),
    v(G2, "Clip du 30/09 à 14h29", "1a-mQOpCbns_ouvHZnyFWWfqY-ZFocuVk", 245),
  ];
  const DEV = "Intensité, Solidarité, Engagement, Respect, Excellence";
  const PROTOCOLES = [
    { key: "dribbles", title: "Protocole dribbles", exkind: "echauffement", url: "https://drive.google.com/file/d/1RirhoCc98V0sa7wz4uU4FMRqux8_gGKX/view?usp=drivesdk", body:
`Par 2, avec 1 ballon par joueur, puis un joueur avec 2 ballons et un joueur sans ballon. Face à face : un joueur recule, l'autre avance. Possible seul, en travaillant l'aller-retour.
TOUS LES DRIBBLES DOIVENT ÊTRE VITES ET FORTS, À HAUTEUR DE GENOU.
# Un ballon par joueur
- Dribbles main droite, pied-balle
- Dribbles main gauche, pied-balle
- Dribbles main droite vite, avant/arrière
- Dribbles main gauche vite, avant/arrière
- Dribbles main droite vite, droite/gauche
- Dribbles main gauche vite, gauche/droite
- Dribbles main droite, in and out
- Dribbles main gauche, in and out
- Cross, dans le dos, entre les jambes : le plus de changements possible sur la longueur
# Un joueur avec 2 ballons
> Il avance, l'autre recule et perturbe sur les bras ou freine la progression, mains sur les épaules du partenaire. Seul : pas de perturbateur, retour en marche arrière.
- Dribbles simultanés
- Dribbles alternatifs
- Dribbles avant/arrière
- Dribbles droite/gauche
- Changement de main cross
- Changement de main : 1 cross / 1 dans le dos
- Changement de main : 1 cross / 1 entre les jambes
# Rappel
> ` + DEV },
    { key: "passes", title: "Protocole passes", exkind: "echauffement", url: "https://drive.google.com/file/d/16ErHC2qqPx8GPnzVTaoD6ndlLiNU3vP0/view?usp=drivesdk", body:
`Par 2, avec 1 ballon par joueur, face à face ou seul face à un mur.
TOUTES LES PASSES DOIVENT ÊTRE FORTES ET VITES.
# 10 passes de chaque
- 10 passes directes main droite
- 10 passes directes main gauche
- 10 passes désaxées (pied droit / main droite)
- 10 passes désaxées (pied gauche / main gauche)
- 10 passes en l'air main droite après 2 dribbles
- 10 passes en l'air main gauche après 2 dribbles
- 10 passes à terre main droite après 2 dribbles
- 10 passes à terre main gauche après 2 dribbles
- 10 passes main droite en alternant à terre et en l'air après changement de main
- 10 passes main gauche en alternant à terre et en l'air après changement de main
# Rappel
> ` + DEV },
    { key: "tirs", title: "Protocole tirs", exkind: "exercice", url: "https://drive.google.com/file/d/1X4cVCYMPS_UWvxtqTLOXeaaK0Q4GcDkj/view?usp=drivesdk", body:
`Par 2, 1 ballon pour 2.
# A · Tirs en course
> D dos au panier à 6 m du cercle. T passe à D, court, arrêt simultané devant D, main à main, D lève 1 bras, départ en dribble.
- Tir en course main droite, tir poussé
- Tir en course main gauche, tir poussé
- Tir en course main droite, lay-up
- Tir en course main gauche, lay-up
- Tir en course main droite, lay-back
- Tir en course main gauche, lay-back
- Tir après arrêt simultané à droite
- Tir après arrêt simultané à gauche
# B · D dans l'axe à 2 m du cercle
> D dos au panier, dans l'axe. D passe à T, départ en dribble, arrêt simultané devant D, feinte de tir.
- Engagé à droite, tir croché
- Engagé à gauche, tir croché
- Enroulé à droite, tir croché
- Enroulé à gauche, tir croché
- Tear drop main forte
# C · D décalé sur le côté
> D dos au panier, décalé (d'abord à droite, puis à gauche). D passe à T qui reçoit la balle en mouvement et dribble vers D.
- Feinte de passe vers l'extérieur, appuis droite-gauche, à droite
- Enrouler le défenseur, appuis droite-gauche, à droite
- Feinte de passe vers l'extérieur, appuis gauche-droite, à gauche
- Enrouler le défenseur, appuis gauche-droite, à gauche
# D · Lancers francs
- 1 lancer franc les yeux ouverts, suivi d'un lancer franc les yeux fermés
- 2 lancers francs en chantant dans sa tête
- 2 lancers francs avec un partenaire qui perturbe, pose des questions, chambre…
# Rappel
> ` + DEV },
    { key: "mobilite", title: "Mobilité articulaire (3 routines)", exkind: "echauffement", url: "https://docs.google.com/document/d/1GBIehlS89ZLEeWA4uEqZgTNcLEuAkS1el4mwtgCm7v4/edit", body:
`Trois routines de mobilité, à faire avant la séance.
# Routine 1 · Shin Box
> Mains au sol, mains face à soi, puis mains derrière la tête, à chaque partie.
- Partie 1 : deux genoux au sol, dos le plus vertical possible, passer dans la position opposée — 10 répétitions
- Partie 2 : deux genoux au sol, passer la jambe arrière vers l'avant, tendue dans l'axe du pied avant — 5 répétitions de chaque côté
- Partie 3 : deux genoux au sol, passer la jambe arrière vers l'avant, pieds l'un contre l'autre (étirement adducteurs) — 5 répétitions de chaque côté
# Routine 2 · Fente Spiderman avec rotation du bras
- Partie 1 : 5 s bassin poussé vers l'avant et vers le bas (genou arrière au sol)
- Partie 1 : 5 rotations du bras côté jambe avant
- Partie 1 : 5 rotations du bras côté jambe arrière
- Partie 1 : 5 s bassin poussé vers l'avant et vers le bas (genou arrière décollé)
- Partie 2 : bassin vers l'avant et le bas, décoller la main proche du pied avant, passer la jambe arrière vers l'avant, retour avant de reposer la main (niveau 2 : attraper le pied) — 5 répétitions de chaque côté
# Routine 3 · Étirements courts et appui unipodal
> Enchaînement sur la même jambe, sans poser le pied au sol : 5 s chacun.
- Étirement moyen-fessier (5 s)
- Étirement fessier / ischios (5 s)
- Étirement quadriceps (5 s)
- Étirement fléchisseurs de hanche (5 s)
- Appui unipodal 1 : pied sur une ligne, chercher le point le plus loin possible à l'opposé avec le pied libre — 5 répétitions de chaque côté
- Appui unipodal 2 : fente arrière contrôlée, puis remonter le genou à hauteur de hanche le plus vite possible — 5 répétitions de chaque côté
- Appui unipodal 3 : fente arrière contrôlée, puis sauter en montant le genou et amortir la réception — 5 répétitions de chaque côté` },
  ];
  const T = "1 contre 1 (stage Vichy)";
  const c = (g, title) => ({ g, title });
  const CONSEILS = [
    c(T, "Le 1x1 n'existe pas de manière isolée : règlement, espace, temps, opposition, partenaires, ballon et panier jouent tous."),
    c(T, "Les 3 principes fondamentaux : conserver, progresser, marquer."),
    c(T, "Le 1x1 est un duel à complexité variable : moins d'espace, moins de temps, plus d'adversaires, moins de soutiens ou le ballon en main rendent la tâche plus complexe."),
    c(T, "Le défi : former des joueurs capables de s'adapter à chaque nouvelle situation (capacité d'adaptation)."),
    c("Sans ballon", "Démarquage : reconnaître le passeur, les espaces (occupés ou libérés, larges ou réduits, près ou loin du panier) et les positions des défenseurs et des partenaires."),
    c("Sans ballon", "Réception : près ou loin du panier (valeur de l'action future : 2 ou 3 points), à l'arrêt ou en mouvement."),
    c("Après la réception", "Après démarquage : tirer, attaquer en réception (« stampede »), démarrer et attaquer l'espace, déséquilibrer, dribbler pour gagner de l'espace, ou renoncer et passer."),
    c("Après la réception", "Après réception sans démarquage (« hop ») : tirer, attaquer le close-out, déséquilibrer avec ou sans dribble, obtenir un avantage et finir, ou renoncer et passer."),
    c("Avec ballon", "À partir du dribble : attaquer l'espace et lire la réponse défensive ; feintes, in & out, cross jab, crossover, modifier les hauteurs et les angles du dribble et du corps."),
    c("Avec ballon", "Déséquilibrer le défenseur : feintes de tir, de départ ou de passe ; dribble d'amplitude pour attaquer sa réponse ; changements de main pour changer d'espace."),
    c("Avec ballon", "Dribble : protéger le ballon, transférer le poids du corps sur un pied pour gagner de l'espace ou finir, maîtriser les feintes d'épaules, le footwork, l'accélération et la décélération, et utiliser la main libre pour maintenir l'espace."),
    c("Avec ballon", "Anticiper et agir avec détermination pour capter un éventuel rebond offensif."),
  ];
  window.FormationSeed = { VIDEOS, PROTOCOLES, CONSEILS, G1, G2,
    FOLDERS: [["Dossiers Drive", "Vidéos du stage BF (15 vidéos)", "https://drive.google.com/drive/folders/1zvYQvJLBsYP7SpqIVvkeOaRMUYAEIE2-"],["Coach espagnol — dossiers Drive", "Coach espagnol (tout le dossier)", "https://drive.google.com/drive/folders/1vHfwBfiAGyVRX7yqG-gsePXnIeNLLz2O"],
      ["Coach espagnol — dossiers Drive", "1 contre 1 (13 vidéos + PDF)", "https://drive.google.com/drive/folders/19GLNWTW9x4XQ4xDMDcnbXXLwBZH1Njwe"],
      ["Coach espagnol — dossiers Drive", "Jeu rapide (vidéos de Ferran)", "https://drive.google.com/drive/folders/19C4xHcWlbG549s-UkKMhje3M2REtjBZ9"],
      ["Coach espagnol — dossiers Drive", "PDF « Situations pédagogiques : le 1 contre 1 » (Vichy)", "https://drive.google.com/file/d/1cwugiKLlVe4QEOaKEslx8t8fSgFatN1W/view?usp=drivesdk"],
      ["Dossiers Drive", "Doc complémentaires (dribble, tir, passes, mobilité)", "https://drive.google.com/drive/folders/13cIFInP1dNJbvh9HK0yxtFy9lp3Ad5Q4"]] };
})();
