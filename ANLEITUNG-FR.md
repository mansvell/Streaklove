# StreakLove

Application web privée pour deux partenaires. [Ouvrir StreakLove](https://streaklove.vercel.app/)

## Adresse et installation

Le projet Vercel porte le nom streaklove. Le domaine actuel utilise le même stockage privé et les comptes existants. Pour continuer, chaque personne doit se connecter sur [streaklove.vercel.app](https://streaklove.vercel.app/) avec son identifiant et son mot de passe, installer l’application depuis cette adresse et réactiver les notifications. Les permissions, cookies et clés locales dépendent du domaine. Les deux anciennes adresses sont désactivées par middleware.js, qui renvoie le statut HTTP 410.

## Premier essai à deux

1. Sur chaque iPhone, ouvrir le lien dans Safari. Choisir **Partager** puis **Sur l’écran d’accueil**. Lancer l’application depuis son icône avant de créer le compte.
2. Chaque personne choisit son surnom, son identifiant et un mot de passe unique de douze caractères ou plus. Les conserver dans un gestionnaire de mots de passe. Il n’existe pas de réinitialisation par e-mail.
3. Une seule personne touche **Générer mon code** et l’envoie à l’autre par un canal privé. Le code est à usage unique et expire en trente minutes. La seconde personne entre les douze caractères dans **Code reçu**. Depuis l’accueil, **J’ai un code** donne accès à la création de compte ou à la connexion.
4. Dans **Mon espace → Comparer nos clés de chiffrement**, lire le code à voix haute ensemble. Les deux valeurs doivent être identiques. En cas de différence, ne pas envoyer de contenu.
5. Ouvrir la cloche pour autoriser les notifications sur chaque appareil et choisir les catégories. Les alertes ne contiennent ni photo, ni vidéo, ni texte privé, ni prénom.
6. Tester avec une photo ordinaire programmée quelques minutes plus tard. Sur l’autre appareil, vérifier que le compte à rebours est visible sans aperçu. Vérifier la lecture à l’heure prévue.

## Nom affiché

Dans **Mon espace**, toucher le crayon à côté du nom. Chaque personne peut modifier son prénom ou son surnom, jusqu’à 24 caractères. Le nom est visible au prochain rafraîchissement du partenaire. L’identifiant de connexion et les clés restent inchangés.

## Administration

1. Ouvrir [l’administration](https://streaklove.vercel.app/#controll) dans le navigateur et se connecter avec le compte choisi. Vérifier le @identifiant. Confirmer avec le code privé à usage unique et le mot de passe de ce compte. Ne jamais transmettre ce code à un tiers. Une fois l’opération réussie, supprimer le fichier d’activation.
2. Pour les accès suivants, utiliser **Mon espace → Administration** et confirmer le mot de passe. L’autorisation temporaire est liée à la session de cet appareil. Elle expire après 15 minutes. Quitter la page ou passer en arrière-plan verrouille le tableau de bord.
3. **Comptes** indique les noms, identifiants, associations et les dates d’inscription disponibles depuis cette mise à jour. Toucher **Envois** pour filtrer sur un compte. Les compteurs portent sur les éléments actuellement référencés. Un média vidéo compte pour un seul envoi, indépendamment du nombre de fragments. Les messages comprennent les mots doux encore présents dans les activités, les messages du chat et les anciennes envies avec leurs réponses.
4. Filtrer par auteur, référence, type ou date locale de création. Utiliser le bouton d’actualisation pour voir les changements. Les textes déchiffrables du couple de l’administrateur sont affichés localement. Les surprises de ce couple conservent leurs restrictions d’ouverture. Pour les autres couples, seuls les renseignements de gestion et les motifs de signalement sont accessibles. Les fichiers bruts, mots de passe, clés et codes intimes restent exclus.
5. Le drapeau sur un envoi reçu permet de le signaler. **Classer** retire le signalement. **Supprimer** demande une confirmation et retire l’envoi pour les deux partenaires. Une envie emporte sa réponse. Retirer une réponse seule conserve l’envie. Le raccourci rattaché à un mot doux est retiré avec lui. Les pièces déjà attribuées sont conservées. Les copies enregistrées en dehors de StreakLove ne peuvent pas être effacées.
6. Si un fichier reste en attente après le retrait d’accès, utiliser **Réessayer**. Les tâches de nettoyage utilisent les chemins enregistrés côté serveur. **Journal** conserve les 80 dernières décisions de modération, sans texte ni photo.

Pour une nouvelle installation, configurer sur le serveur la variable sensible STREAKLOVE_ACTIVATION_SHA256 avec le SHA-256 hexadécimal d’un code aléatoire privé de 40 caractères hexadécimaux, calculé sur le texte sans saut de ligne. Aucune valeur d’activation ne figure dans cette archive. Conserver la variable lors des redéploiements. L’activation est liée à l’identifiant interne du compte et à cette configuration. Une suppression du compte administrateur invalide le code utilisé.

## Les quatre espaces

- **Accueil** affiche les pièces reçues par chacun, les prochaines surprises, les activités récentes et les mots doux. Touchez un message pour l’envoyer. Le bouton + permet de rédiger un mot de 90 caractères au maximum et d’enregistrer jusqu’à quatre raccourcis personnels. Le cœur sur la photo des oursons rejoue l’animation sans rien envoyer. L’animation respecte la préférence de réduction des mouvements.
- **Chat** propose onze animations, dont Feux d’artifice, Bulles, Étonnement et Câlin, à faire défiler horizontalement. Un appui envoie l’animation, un autre sur la bulle la rejoue localement. Le menu à trois points propose de répondre ou de supprimer. L’auteur peut retirer son envoi pour les deux. Le destinataire peut le masquer pour lui-même ou le signaler. Aucun accusé de lecture n’est transmis.
- **Calendrier** affiche la date choisie avec deux onglets. Le premier regroupe les surprises du jour, le second permet de créer, modifier et supprimer des événements communs. L’heure facultative de l’événement reste identique pour les deux partenaires. Les cercles indiquent les surprises et les points verts les événements. Les souvenirs antérieurs restent accessibles.
- **Nous** permet à chacun de renseigner la rencontre, le premier rendez-vous, le premier bisou, le début de la relation, le premier X et les deux fiches personnelles. Toutes ces informations sont facultatives et modifiables au crayon. Saisir une taille en centimètres ou en mètres. L’âge et le nombre de jours ensemble se calculent automatiquement. Les anniversaires enregistrés apparaissent dans le calendrier.

## Depuis l’accueil

**Live Touch** reste disponible. Toucher simultanément le même endroit sur les deux appareils pendant deux secondes pour déclencher un cœur.

**Talkie-walkie** ouvre un canal vocal. Inviter le partenaire, puis rejoindre tous les deux le canal et autoriser le microphone. Maintenir le bouton pour parler, le relâcher pour écouter. Une prise de parole est limitée à 30 secondes. Quitter la page ou passer en arrière-plan ferme la transmission. Le canal utilise WebRTC avec STUN, et un relais audio chiffré par blocs en cas d’échec de la liaison directe. Le relais utilise AudioWorklet et un cache temporaire de six secondes. Il peut présenter un délai ou des coupures selon le réseau. Garder la page ouverte sur les deux appareils. Aucune piste audio du talkie-walkie n’est ajoutée au stockage des surprises.

## Données locales

Le navigateur conserve dans IndexedDB le contenu chiffré des messages synchronisés. StreakLove nécessite une connexion pour vérifier les droits et les suppressions. Le serveur garde jusqu’à 150 messages récents avec leur contenu chiffré. Les références des messages plus anciens sont gardées dans la limite de 10 000 messages par couple. Un nouvel appareil ou un navigateur longtemps absent peut ne pas avoir les messages précédents. Une suppression se répercute sur les copies locales lors de la prochaine synchronisation. Les données locales peuvent être évincées par le système ou supprimées par l’utilisateur.

Après ouverture, utiliser **Enregistrer sur cet appareil** pour les photos et vidéos du calendrier sans expiration et hors mode intime. Sur iPhone choisir l’enregistrement dans Photos ou Fichiers lorsque la feuille de partage le propose. Cette copie indépendante ne peut plus être révoquée. Elle ne libère pas la place de l’original chiffré sur Vercel.

## Pièces

Après ouverture d’une photo ou d’une vidéo du calendrier, le destinataire peut offrir de 1 à 10 pièces, confirmer explicitement 0 pièce ou refermer et décider plus tard. La note confirmée est définitive. Les pièces s’ajoutent au score de l’auteur, sans débit pour l’autre personne. Elles n’ont aucune valeur monétaire. Les totaux restent acquis dans le couple même après expiration des médias. Une dissociation efface les totaux et les échanges du couple.

## Publier une surprise

1. Choisir le jour, puis **Programmer une surprise**. Par défaut, la date d’ouverture est celle d’aujourd’hui. Une date future sélectionnée explicitement est respectée. Les heures de saisie et de lecture sont locales à chaque appareil.
2. Choisir une photo ou une vidéo avec **Galerie**, **Photo** ou **Filmer**. Un seul média par surprise et cinq surprises par jour et par personne. Le quota se calcule dans le fuseau de la personne ayant généré le code de liaison.
3. Développer **Indice, durée et mode intime** pour les réglages facultatifs. Le message reste caché jusqu’à l’ouverture. L’indice est visible dès la publication. Ne pas saisir d’information sensible dans l’indice.
4. La durée de disponibilité est facultative. L’expiration se calcule depuis l’heure prévue. Sans expiration, l’auteur peut corriger l’heure ou la date avant l’échéance. Le média, la durée de conservation et le message ne peuvent pas être remplacés.
5. Contrôler le contenu avant de toucher **Publier la surprise**. Aucune suppression manuelle de la publication du calendrier n’est proposée à l’un ou l’autre des partenaires. L’expiration programmée et la dissociation restent possibles. Pour les contenus intimes, l’auteur peut retirer l’accès à son partenaire sans effacer le fichier.

## Vidéos

La taille maximale est de 25 Mo par fichier. Les formats acceptés sont MP4, MOV et WebM. Pour faciliter la lecture entre appareils, privilégier MP4 avec vidéo H.264 et son AAC. L’app ne convertit pas les codecs et ne retire pas les métadonnées des vidéos. Les coordonnées du lieu de tournage peuvent être présentes dans le fichier original.

Le navigateur chiffre chaque fragment de 2 000 000 octets indépendamment avec AES-GCM. Chaque fragment est lié au couple, au transfert et à sa position. Le serveur vérifie les reçus de stockage avant de publier le message chiffré. Une tâche différée nettoie les fragments des transferts abandonnés. Après vérification des droits d’accès, un ticket de cinq minutes lié à la session, à la publication et à sa révision permet de récupérer les fragments privés. L’app reconstruit le fichier en mémoire avant de le lire. La fermeture de l’écran de lecture libère l’URL locale de la vidéo.

## Intimité et dissociation

Le mode intime est désactivé par défaut. Dans **Mon espace → Mode intime**, chaque personne doit déclarer être adulte, confirmer son accord et choisir un code personnel à six chiffres. Il s’agit d’une déclaration volontaire. Le service ne vérifie pas l’identité civile. Chaque ouverture exige le code du lecteur. Cinq erreurs déclenchent un blocage de quinze minutes. Il n’y a pas de récupération du code. Retirer son accord bloque l’accès pour les deux, sans supprimer les fichiers. Le rétablir peut redonner accès aux contenus encore valides.

La révocation interdit les nouvelles lectures côté serveur. Un écran déjà ouvert se ferme lors de la prochaine synchronisation ou à expiration. Un média déjà consulté peut être enregistré ou copié. L’application ne contrôle pas les copies effectuées sur l’appareil.

**Mon espace → Dissocier les comptes** ferme l’espace et supprime ses contenus pour les deux partenaires. Les comptes indépendants subsistent. Après dissociation, chacun peut supprimer son propre compte en confirmant son mot de passe. Une erreur de suppression physique est signalée si le stockage ne confirme pas la suppression. Ne pas utiliser pour des images hautement sensibles avant une revue de sécurité indépendante.

## Choix iPhone

- [Web Push](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) demande une application ajoutée à l’écran d’accueil sur iOS ou iPadOS 16.4 ou ultérieur et une autorisation explicite. La remise d’une notification à la seconde exacte dépend du système et du réseau. L’heure de déverrouillage est contrôlée séparément sur le serveur.
- [Vibration web](https://caniuse.com/vibration) indisponible sur Safari iPhone. Touch utilise lumière, particules et son après interaction si les réglages l’autorisent. Les appareils compatibles reçoivent aussi les vibrations. Une version native utiliserait [Core Haptics](https://developer.apple.com/documentation/corehaptics).
- Le code personnel est contrôlé côté serveur. Une version native pourrait déverrouiller un secret du trousseau avec [LocalAuthentication](https://developer.apple.com/documentation/localauthentication). Cette version ne demande pas Face ID.

## Architecture et limites de confiance

- React, JavaScript et Vite. Polices DM Sans et Cormorant Garamond servies localement. Animation du cœur en Canvas 2D.
- Les médias, messages, indices, fiches, événements, mots doux, anciennes envies et votes sont chiffrés sur l’appareil avec Web Crypto. Le secret partagé ECDH P-256 est dérivé avec HKDF-SHA-256 pour chaque couple. Chaque contenu est protégé par AES-GCM avec un vecteur aléatoire. Le code de comparaison est dérivé séparément. La clé privée est stockée sous forme non exportable dans IndexedDB et sauvegardée sur le serveur sous forme chiffrée avec une clé dérivée du mot de passe par PBKDF2-SHA-256. La preuve de connexion, distincte de la clé de déchiffrement, est traitée avec scrypt côté serveur. Les sessions utilisent un cookie Secure, HttpOnly et SameSite Strict valable trente jours.
- Le serveur connaît les identifiants, surnoms, clés publiques, associations, horaires, événements, préférences, notes et totaux de pièces. Le code intime protège l’accès au serveur, il ne constitue pas une seconde clé cryptographique.
- Live Touch utilise un canal WebRTC lorsque les réseaux le permettent, avec un serveur STUN de Google. Cela peut exposer les adresses IP aux pairs. Le repli par cache Vercel a plus de latence. Les échantillons de doigt et données de négociation sont éphémères. Les autres interactions se synchronisent par consultation périodique, environ 1,7 seconde sur le chat et 6,5 secondes dans les autres espaces au premier plan. Une connexion Internet est nécessaire.
- Vercel Functions et stockage Blob privé en région Francfort. État de petite taille avec écritures conditionnelles par ETag, séparé des fichiers chiffrés. Vercel Queues programme les notifications et les suppressions. Les tâches contrôlent la révision du contenu avant d’agir. L’accès aux éléments expirés est refusé indépendamment du traitement de la file. En cas d’alerte sur une tâche, contrôler les journaux Vercel et la suppression du fichier concerné.
- Instance personnelle. L’inscription est accessible aux visiteurs, les espaces sont privés. Limite de 240 contenus actifs par couple. Ne pas ouvrir le service à une large audience sans base transactionnelle, quotas par origine, protections contre les abus, suivi des coûts et audit des accès. Les lectures et écritures sont soumises aux quotas du compte Vercel.

## Développement

Node.js 24 et npm. Depuis le répertoire extrait, exécuter les commandes suivantes.

```sh
npm ci
npm test
npm run build
```

Le serveur Vite seul ne fournit pas les routes de données. Pour travailler sur une nouvelle instance, créer un projet Vercel Vite, y associer un stockage **Blob privé** réservé à cette instance et activer les déclencheurs Vercel Queues décrits dans vercel.json. Le jeton BLOB_READ_WRITE_TOKEN doit rester dans les variables du serveur. Aucun secret ni compte n’est inclus dans cette archive. Les clés Web Push sont générées au premier usage. Tester avec un déploiement HTTPS isolé. Ne jamais relier une prévisualisation non fiable au stockage de production.

Les 29 tests couvrent notamment les permissions, le chiffrement, les dates de déverrouillage, les médias, les pièces, les préférences, la modération, les messages, les invitations et les conflits de modification. Les essais locaux dans Chromium ne remplacent pas une validation sur deux iPhone physiques.
