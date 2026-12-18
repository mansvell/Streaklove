# Transférer StreakLove vers Supabase

Le site et son API restent sur Vercel. PostgreSQL conserve les comptes, les couples, les messages chiffrés et les métadonnées des surprises. Supabase Storage reçoit les fichiers chiffrés dans un bucket privé. Les identifiants, les mots de passe existants, les clés emballées et les sessions restent gérés par l’API de StreakLove. Supabase Auth ne contient donc pas les comptes de cette application.

## Instance en production

StreakLove démarre sur une base neuve. Les données de test de Vercel Blob ne sont pas importées. Le site utilise uniquement Supabase et refuse de fonctionner si la configuration de stockage manque. Les comptes se trouvent dans **Table Editor → streaklove → accounts**, les couples dans **couples** et les médias chiffrés dans **Storage → streaklove-sealed**.

Vercel signe chaque requête vers la fonction **streaklove-store** avec une clé Ed25519 réservée à la production (**STREAKLOVE_SIGNING_KEY**, PKCS#8 DER encodé en base64). La fonction vérifie la signature et la date avant de consulter la base. Elle utilise la clé serveur fournie par Supabase à son propre environnement. Seule la clé publique de vérification est versionnée. Pour une autre installation, générer une nouvelle paire et remplacer la clé publique dans la fonction. Déployer la fonction avec sa vérification de signature interne et sans vérification JWT. Configurer **SUPABASE_URL**, **SUPABASE_PUBLISHABLE_KEY** et **STREAKLOVE_STORAGE=supabase** sur Vercel. Le contrôle de production vérifie le stockage privé et la lecture limitée à une session avant publication.

Les instructions de transfert ci-dessous concernent uniquement une autre instance encore vierge. La procédure de transfert utilise une clé serveur temporaire et échoue si la base est déjà initialisée.

## Exercice sur un ordinateur

Le projet local **streaklove** utilise les conteneurs du CLI Supabase. Il démarre avec une base distincte et des clés générées au premier lancement. Il ne demande aucun compte cloud. Utiliser uniquement des données de test et garder les ports Docker privés.

1. Démarrer Docker avec Node.js 24 installé, puis exécuter `npm ci` à la racine du dépôt.
2. Lancer `npm run school:check`, puis `npm run school`. Le premier démarrage télécharge les images et applique la migration.
3. Ouvrir [StreakLove](http://127.0.0.1:4173) dans deux profils de navigateur différents. Créer deux comptes de test et les associer avec le code de couple.
4. Ouvrir [Supabase Studio local](http://127.0.0.1:55423) et choisir le schéma **streaklove** dans **Table Editor**. Les tables **accounts** et **couples** contiennent les comptes et les espaces communs. Les médias chiffrés se trouvent dans **Storage → streaklove-sealed**.
5. Fermer le serveur avec Ctrl+C puis exécuter `npm run school:stop` pour arrêter les conteneurs en conservant les données locales.

Le serveur écoute sur cet ordinateur uniquement. L’application consulte périodiquement son API. Les notifications push, les tâches différées de Vercel et l’activation administrateur sont désactivées pour cet exercice. L’expiration des accès reste contrôlée à la lecture. Ne pas utiliser cette base comme destination du transfert des données existantes.

## Préparer la destination en ligne

1. Sur le projet StreakLove à Francfort, [la migration SQL](migrations/20261217222920_streaklove.sql) est déjà appliquée. Ne pas la rejouer. Pour une nouvelle instance, appliquer cette migration une seule fois sur un projet dédié. Vérifier que le bucket **streaklove-sealed** est privé et que les tables du schéma **streaklove** sont protégées par RLS. Les deux fonctions de l’API sont réservées au rôle serveur.
2. Préparer sur le serveur et dans l’environnement temporaire de transfert les variables **SUPABASE_URL** et **SUPABASE_SECRET_KEY** (clé secrète commençant par sb_secret_). Ne pas les mettre dans un fichier versionné ou dans une variable VITE_. Dans Vercel, activer la clé secrète uniquement en production. Configurer **SUPABASE_PUBLISHABLE_KEY** pour les notifications Realtime. Conserver la variable d’activation de l’administrateur.
3. Depuis la racine du dépôt, utiliser Node.js 24 et lancer `npm ci`, `npm test`, puis `npm run build`.

## Transférer sans écraser de données

1. Vérifier la lisibilité de l’ancien stockage avec `npm run migrate:supabase`. Cette commande ne modifie rien. Elle utilise le jeton serveur **BLOB_READ_WRITE_TOKEN**. Pour partir d’une sauvegarde complète, définir à la place **STREAKLOVE_BACKUP_DIR** sur un dossier privé contenant **v1/state.json** et **v1/sealed/**. Une archive de code ne contient pas ces données.
2. Si Vercel Blob est suspendu, attendre le rétablissement de l’accès ou récupérer une sauvegarde complète. Ne pas initialiser de comptes de remplacement. Ne pas vider les données des navigateurs.
3. Pour la bascule, déployer cette version avec **STREAKLOVE_STORAGE=maintenance** sur Vercel. Vérifier que les requêtes d’écriture sont bloquées et que les opérations précédentes sont terminées. Éviter les autres déploiements actifs sur le même stockage. Prévoir une interruption brève et surveiller les tâches planifiées.
4. Sur la machine de transfert sécurisée, définir aussi **STREAKLOVE_STORAGE=maintenance** puis lancer `npm run migrate:supabase -- --apply`. Cette variable locale confirme le gel des écritures, elle ne l’active pas à distance. Le transfert vérifie les empreintes des fichiers copiés, l’état de la source et le contenu des tables après import. Il refuse une base déjà remplie. Une copie interrompue avant l’import SQL peut reprendre sans remplacer les fichiers existants. Une vidéo en cours d’envoi doit être renvoyée. Les médias expirés ne sont pas importés.
5. Attendre **verified=true** et vérifier les compteurs. En cas d’échec après écriture SQL, ne pas relancer à l’aveugle. Garder la maintenance et comparer les copies.
6. Déployer avec **STREAKLOVE_STORAGE=supabase**. Vérifier deux connexions, les messages, la lecture autorisée d’une surprise, le refus d’une ouverture anticipée et les notifications. Revoir les tâches d’expiration ou d’alerte qui ont échoué pendant l’interruption. Conserver l’origine en lecture seule le temps de valider la copie, puis traiter sa rétention séparément. Le script ne supprime aucun fichier source.

L’application ne prend plus en charge le mode **blob**. En cas de problème, geler les écritures et réconcilier les données avant toute restauration.

## Limites

Les messages conservés uniquement sur un téléphone restent sur ce téléphone. Le canal Realtime transporte un signal vide qui invite l’application à relire l’API authentifiée. Les changements restent vérifiables par consultation périodique si le canal est indisponible. Les écritures comparent une révision globale pour cette petite instance personnelle. Vercel Queues, les notifications Web Push et les échanges éphémères du talkie-walkie restent indépendants de Supabase Storage.
