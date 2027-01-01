# Foyer

Application familiale de gestion du foyer : **courses, tâches, agenda, menu de la semaine, recettes et dépenses**, partagés en temps réel entre les téléphones de la famille. Gratuite, sans publicité, sans pistage.

- **Une page web installable** (PWA) : la même application sur iPhone, Android, tablette et ordinateur, sans passer par les stores.
- **Fonctionne hors ligne** : la liste de courses marche au fond du magasin sans réseau ; tout se synchronise au retour du réseau.
- **Synchronisation gratuite** grâce à [Supabase](https://supabase.com) (offre gratuite), ou **mode local** sans aucun compte.

👉 **Pour installer l'application pour votre famille, suivez [GUIDE-INSTALLATION.md](GUIDE-INSTALLATION.md).** Aucune connaissance technique n'est nécessaire.

## Fonctionnalités

| Module | Ce qu'il fait |
|---|---|
| Accueil | Agenda du jour, repas du jour, tâches dues, anniversaires à venir |
| Courses | Plusieurs listes, classement automatique par rayon (appris si vous corrigez), saisie multiple « lait, 2 baguettes, 500 g de farine », suggestions, articles récents à remettre d'un geste, **mode magasin** (gros affichage, écran toujours allumé) |
| Tâches | Attribution à un membre, échéance, répétition (jours, semaines et jours précis, mois, « N jours après la dernière fois »), historique, annulation |
| Agenda | Vue mois, couleur par membre, événements répétés, anniversaires automatiques, export `.ics` vers Google / Apple / Outlook |
| Repas | Menu midi et soir de la semaine, recette ou texte libre, **ajout des ingrédients de la semaine aux courses** avec quantités additionnées |
| Recettes | Ingrédients et étapes, recalcul selon le nombre de personnes, recherche par nom ou ingrédient, catégories, « coller une recette » depuis un site |
| Dépenses | Total du mois par catégorie, « qui doit quoi » avec remboursements minimaux |
| Père Noël secret | Tirage au sort avec exclusions (couples), budget, envies ; chacun reçoit un lien personnel, sans compte. Le résultat n'est pas synchronisé : il reste sur l'appareil de l'organisateur. À activer dans Modules |
| Famille | Membres (prénom, couleur, date de naissance), lien d'invitation, sauvegarde et restauration en fichier |

## Architecture

- React 19 + TypeScript + Vite, PWA via `vite-plugin-pwa`.
- Données locales d'abord (`src/lib/store.ts`) : tout est en mémoire et dans le stockage du navigateur, chaque modification est horodatée.
- Synchro (`src/lib/cloud.ts`) : une seule table `records` (JSON par élément) dans Supabase, envoi des modifications en attente, récupération incrémentale par horodatage serveur, temps réel par Supabase Realtime. Conflits : la modification la plus récente gagne, élément par élément.
- Sécurité (`supabase/schema.sql`) : règles RLS, chaque foyer ne voit que ses données ; on rejoint un foyer uniquement avec son code d'invitation.

## Développement

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests unitaires (récurrences, rayons, dépenses, synchro…)
npm run build      # vérification des types + build de production dans dist/
```

Les paramètres Supabase peuvent être fournis à la compilation (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`) ou saisis dans l'application.

## Limites connues

- Pas de notifications push (elles demandent un serveur d'envoi ; prévu pour une version suivante).
- L'import de recette par lien n'est pas possible directement depuis le navigateur (restrictions des sites) : utilisez « Coller une recette ».
- Offre gratuite Supabase : le projet est mis en pause après 7 jours sans aucune utilisation (les données sont conservées, un clic le relance).
