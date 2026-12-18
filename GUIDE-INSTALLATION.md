# Guide d'installation (sans connaissances techniques)

Durée : environ **15 minutes**, une seule fois, par une seule personne. Les autres membres de la famille n'auront qu'un lien à ouvrir.

Vous avez besoin : d'un ordinateur (plus confortable) ou d'un téléphone, et d'une adresse e-mail.

---

## Étape 1 : ouvrir l'application

L'application est en ligne à l'adresse :

**https://daviddm95-a11y.github.io/App-foyer/**

Vous pouvez déjà l'essayer avec « Essayer sur cet appareil seulement ». Pour la partager avec la famille, continuez.

## Étape 2 : créer le serveur gratuit (Supabase)

1. Allez sur **https://supabase.com** et cliquez sur **Start your project**.
2. Inscrivez-vous (le plus simple : **Continue with GitHub**, ou avec votre e-mail). Aucune carte bancaire n'est demandée.
3. Cliquez sur **New project** :
   - **Name** : `foyer`
   - **Database Password** : cliquez sur **Generate a password** (vous n'en aurez pas besoin ensuite, mais notez-le quelque part).
   - **Region** : choisissez **West EU (Paris)**.
   - Cliquez sur **Create new project** et patientez 1 à 2 minutes.

## Étape 3 : préparer la base de données

1. Dans le menu de gauche, cliquez sur **SQL Editor**.
2. Cliquez sur **New query** (ou « + »).
3. Ouvrez le fichier [`supabase/schema.sql`](supabase/schema.sql), sélectionnez **tout** son contenu, copiez-le et collez-le dans la zone de texte.
4. Cliquez sur **Run** (en bas à droite). Le message **Success. No rows returned** doit s'afficher.

> Si Supabase affiche un avertissement sur une « opération destructive », vous pouvez confirmer : le script ne supprime aucune donnée.

## Étape 4 : simplifier l'inscription des membres

Par défaut, chaque nouveau compte doit cliquer sur un lien reçu par e-mail, et l'offre gratuite n'envoie que quelques e-mails par heure. Pour une famille, c'est inutile :

1. Menu de gauche : **Authentication**, puis **Sign In / Providers** (ou **Providers**).
2. Ouvrez **Email** et **désactivez « Confirm email »**. Enregistrez (**Save**).
3. Toujours dans **Authentication**, ouvrez **URL Configuration** et mettez dans **Site URL** : `https://daviddm95-a11y.github.io/App-foyer/`. Enregistrez.

## Étape 5 : relier l'application au serveur

1. Dans Supabase, cliquez sur **Project Settings** (roue dentée), puis **API** (ou **Data API** / **API Keys**).
2. Repérez deux informations :
   - **Project URL** (du type `https://abcdefgh.supabase.co`)
   - la clé publique : **anon public** ou **publishable** (commence par `eyJ…` ou `sb_publishable_…`).
   ⚠️ Ne prenez **jamais** la clé `service_role` ou `secret`.
3. Ouvrez l'application, touchez **Partager avec ma famille**, collez l'adresse et la clé, puis **Continuer**.
4. Touchez **Créer mon compte** (e-mail + mot de passe).
5. Donnez un nom à votre foyer (ex. « Famille Martin ») et touchez **Créer**.

Si vous aviez déjà essayé l'application sur cet appareil, elle vous propose de transférer ce que vous aviez saisi.

## Étape 6 : installer l'application sur les téléphones

**iPhone / iPad** : ouvrez l'adresse dans **Safari**, touchez le bouton **Partager** (carré avec une flèche), puis **Sur l'écran d'accueil**.

**Android** : ouvrez l'adresse dans **Chrome**, touchez le menu **⋮**, puis **Installer l'application** (ou **Ajouter à l'écran d'accueil**).

L'icône « Foyer » apparaît comme une application normale.

## Étape 7 : inviter la famille

Dans l'application : **Plus → Famille et réglages → Partager le lien d'invitation**. Envoyez-le par SMS ou WhatsApp. Chaque personne ouvre le lien, crée son compte, et arrive directement dans le foyer, sans rien saisir d'autre.

Ajoutez aussi les membres (y compris les enfants sans téléphone) dans **Famille et réglages → Ajouter un membre** pour leur attribuer des tâches et voir leurs anniversaires.

---

## Questions fréquentes

**C'est vraiment gratuit ?** Oui. L'hébergement de l'application (GitHub Pages) et le serveur (offre gratuite Supabase : 500 Mo, largement assez pour des années d'usage familial) ne coûtent rien.

**« Synchronisation : erreur » ou plus rien ne se met à jour ?** Si personne n'a ouvert l'application pendant 7 jours, Supabase met le projet en pause. Connectez-vous sur supabase.com et cliquez sur **Restore project** (ou **Resume**). Les données sont conservées.

**Et sans réseau ?** L'application fonctionne normalement ; les changements partent dès que le réseau revient.

**Sauvegarder ?** **Famille et réglages → Exporter** télécharge un fichier avec toutes vos données. Faites-le de temps en temps.

**Mot de passe oublié ?** Sur l'écran de connexion, « Mot de passe oublié ? ».
