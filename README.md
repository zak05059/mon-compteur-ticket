# Compteur Ticket · KBOWD Group (version 5.2)

Application mobile (PWA) de suivi des installations FTTH. Elle s'installe sur le téléphone, fonctionne sans réseau et partage les données de l'équipe grâce à Firebase.

## Ce que fait l'application

- **Accueil** : jauge de production du mois, une LED par installation et par jour, état de la journée, difficultés, zones, derniers tickets
- **Tickets** : saisie avec heure de début et de fin (secondes comprises), compteur de performance (Excellent, Dans l'objectif, Hors objectif), compteurs MDU, KO poteaux, Mauvaise adresse non traitée, Problème client, ID affecté
- **Analyse** : quatre sections (Production, Temps, Zones, Jours), rapport PDF et export CSV depuis le Menu
- **Équipe** : consignes, classement du mois, activité de l'équipe, accès par e-mail
- 44 zones, sous-zones nommées, objectif de 3 installations par jour travaillé, mois de travail du 17 au 16

## Nouveautés de la version 5

- **Chronomètre en direct** (Accueil) : « Démarrer » au début de l'intervention, « Terminer le ticket » ouvre le formulaire avec les heures déjà remplies. Le chrono survit à la fermeture de l'application ; il est propre à chaque téléphone. Dans le formulaire, « Maintenant » remplit l'heure actuelle.
- **Calendrier du mois** (Analyse > Calendrier) : chaque jour est coloré selon le résultat (vert = objectif atteint, orange = en dessous, rouge = aucune, bleu = en cours). Toucher un jour ouvre ses tickets.
- **Badges et séries** (Équipe > Badges) : série de jours à l'objectif, meilleure série, dix badges à débloquer. Une notification s'affiche à chaque nouveau badge. Un chip « Série de N jours » apparaît sur l'accueil.
- **Défis** (Équipe > Défis) : trois défis du jour et trois de la semaine, calculés automatiquement à partir de vos tickets, avec une notification quand un défi est relevé. Un chef ou un administrateur peut aussi lancer un **défi d'équipe** (objectif commun, période, classement des contributions). Ce dernier demande de republier `firestore.rules`.
- **Badges de félicitation** : chaque défi relevé, chaque badge gagné et chaque défi d'équipe réussi déclenche un écran de félicitations avec confettis. Dix-huit badges au total, dont huit liés aux défis (premier défi, 10 et 25 défis, journée parfaite, semaine d'or, esprit d'équipe, meilleur contributeur…). Ils se calculent à partir des tickets.
- Menu flottant, transitions entre rubriques, titres en Fraunces (serif).

## Accès par e-mail (administrateur)

Seules les adresses Google autorisées par l'administrateur entrent directement.

1. Onglet **Équipe > Accès**.
2. Saisissez une ou plusieurs adresses (une par ligne ou séparées par une virgule), choisissez le rôle, touchez **Autoriser**.
3. Touchez **Envoyer le lien** pour partager l'adresse de l'application par WhatsApp ou SMS.
4. La personne ouvre le lien, touche « Continuer avec Google » avec l'adresse autorisée et entre aussitôt, avec le rôle choisi.
5. Une adresse non autorisée voit « Accès en attente » et apparaît dans **Demandes d'accès** : acceptez-la d'un geste, ou ignorez-la.
6. **Retirer** coupe l'accès sans supprimer les tickets de la personne.

| Rôle | Ce qu'il peut faire |
|---|---|
| Technicien | Saisir et modifier ses tickets, ajouter des sous-zones, suivre ses consignes, voir le classement |
| Chef d'équipe | Tout cela + modifier tous les tickets, gérer les zones, donner des consignes, noter les techniciens, voir l'activité de l'équipe |
| Administrateur | Tout, plus les réglages et les accès |

Score du classement : 70 % automatique (objectif tenu 50 %, durées dans la cible 30 %, taux de réussite 20 %) + 30 % appréciation du responsable sur 10.

## Mise à jour (à chaque nouvelle version)

1. **Règles Firebase** : Firestore Database > Règles, remplacez tout par le contenu de `firestore.rules`, puis **Publier**.
2. **GitHub** : page d'envoi du dépôt (`Add file > Upload files`), déposez tous les fichiers de ce dossier sans dossier, puis **Commit changes**.
3. Attendez 2 minutes, fermez l'application puis rouvrez-la (deux ouvertures si l'ancienne version s'affiche).

Les numéros de version sont dans `sw.js` (`VERSION`) : changez-le à chaque mise à jour pour forcer le rafraîchissement.

## Première installation

1. **Firebase** : créez le projet, activez *Authentication > Google*, créez Firestore (mode production), publiez `firestore.rules`, ajoutez une application Web et copiez les valeurs dans `firebase-config.js` (ces clés ne sont pas secrètes).
2. **GitHub Pages** : dépôt public, envoyez les fichiers, *Settings > Pages > Deploy from a branch > main / root*.
3. **Domaine autorisé** : Firebase > Authentication > Paramètres > Domaines autorisés > ajoutez `votre-nom.github.io`.
4. **Premier administrateur** : la première personne qui se connecte, quand le projet est neuf, devient administrateur. Connectez-vous donc vous-même avant de partager le lien.
5. **Installer** : Android (Chrome) bouton « Installer » ; iPhone (Safari) Partager > Sur l'écran d'accueil.

## Hors connexion

Sans réseau, la saisie continue : les tickets sont gardés sur le téléphone et envoyés au retour de la connexion. L'indicateur en haut à droite affiche *Hors ligne*, puis *Synchronisé*. La première génération d'un PDF demande une connexion.

## Règles de calcul

- Mois de travail : du 17 au 16 du mois suivant (réglable). Dimanche jamais travaillé ; un samedi sur deux à partir du 07/11/2026 (réglable). Fériés et congés à déclarer dans les réglages.
- Un ticket OK n'est compté qu'une fois. Un même numéro peut être ressaisi seulement si les tickets existants sont KO et le nouveau OK.
- Un KO demande au moins une difficulté ; « Autre imprévu » demande une observation.
- Objectif de durée appliqué : type + zone, sinon type, sinon zone, sinon objectif général (2h00 excellent, 3h00 objectif par défaut).
- Une installation sans heures compte dans la production mais pas dans les durées.

## Fichiers (tous à la racine, sans dossier)

```
index.html  style.css  app.js  data.js  store.js  pdf.js   application
sw.js  manifest.webmanifest                                 hors ligne et installation
firebase-config.js  firestore.rules  firebase.json          Firebase
icon-*.png  maskable-512.png  apple-touch-icon.png  favicon.png  logo.jpg
```

## Design

Interface claire et sobre, une seule couleur d'accent (le violet KBOWD). Les autres couleurs ne servent qu'aux statuts : vert = réussi, rouge = KO, orange = attention, bleu = attente. Thème clair par défaut, sombre ou automatique dans le Menu.

Polices : Fraunces (titres et grands chiffres), Plus Jakarta Sans (texte), IBM Plex Mono (numéros de ticket, durées). Les animations n'utilisent que le mouvement et l'opacité ; elles s'arrêtent si le téléphone est réglé sur « réduire les animations ».
