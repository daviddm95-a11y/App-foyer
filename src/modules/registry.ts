// Catalogue des modules de l'application. Chaque foyer choisit ceux qu'il affiche.

export type FieldType =
  | 'text' | 'textarea' | 'number' | 'money' | 'date' | 'select' | 'member' | 'members'
  | 'url' | 'phone' | 'email' | 'address' | 'rating' | 'bool' | 'photo' | 'barcode' | 'checklist';

export interface FieldDef {
  id: string;
  label: string;
  type: FieldType;
  options?: string[];
  placeholder?: string;
  /** Date à rappeler dans « À venir » (contrôle technique, fin de garantie…). */
  remind?: string; // libellé du rappel, ex. « Contrôle technique »
  required?: boolean;
  /** Afficher sur la ligne de la liste. */
  inList?: boolean;
}

export interface LogDef {
  label: string; // « Carnet de santé »
  types: string[];
  withAmount?: boolean;
  withNext?: boolean; // prochaine échéance
  quick?: string; // type enregistré d'un geste (« Arrosé aujourd'hui »)
}

export interface CollectionDef {
  singular: string;
  fields: FieldDef[];
  title: string; // champ titre
  groupBy?: string; // champ select servant d'onglets
  logs?: LogDef;
  countdown?: string; // champ date : compte à rebours (voyage, projet)
  empty: string;
}

export interface ModuleDef {
  id: string;
  name: string;
  emoji: string;
  color: string;
  group: 'Quotidien' | 'Cuisine' | 'Argent' | 'Maison' | 'Famille' | 'Sorties et projets';
  description: string;
  route: string; // page dédiée, ou /m/<id> pour les collections
  collection?: CollectionDef;
  defaultOn?: boolean;
}

const C = {
  vert: '#2f8f6b',
  bleu: '#3b6fb6',
  ciel: '#2f8f9d',
  orange: '#d9822b',
  rouge: '#c0563f',
  rose: '#c2557f',
  violet: '#7b5cb8',
  jaune: '#c99a1d',
  olive: '#6f8a2f',
  brun: '#8a6142',
  ardoise: '#55657a',
};

export const MODULES: ModuleDef[] = [
  // ---- Quotidien
  { id: 'courses', name: 'Courses', emoji: '🛒', color: C.vert, group: 'Quotidien', description: 'Listes partagées, rangées par rayon', route: '/courses', defaultOn: true },
  { id: 'agenda', name: 'Agenda', emoji: '📅', color: C.bleu, group: 'Quotidien', description: 'Rendez-vous, anniversaires, jours fériés', route: '/agenda', defaultOn: true },
  { id: 'taches', name: 'Tâches', emoji: '✅', color: C.ciel, group: 'Quotidien', description: 'Qui fait quoi, et pour quand', route: '/taches', defaultOn: true },
  { id: 'routines', name: 'Routines', emoji: '🔁', color: C.violet, group: 'Quotidien', description: 'Les gestes qui reviennent, à qui le tour', route: '/routines', defaultOn: true },
  { id: 'notes', name: 'Notes', emoji: '📝', color: C.jaune, group: 'Quotidien', description: 'Bloc-notes partagé avec cases à cocher', route: '/notes', defaultOn: true },
  { id: 'ordures', name: 'Poubelles', emoji: '🗑️', color: C.olive, group: 'Quotidien', description: 'Jours de collecte et rappel la veille', route: '/poubelles', defaultOn: true },
  { id: 'messages', name: 'Messages', emoji: '💬', color: C.bleu, group: 'Quotidien', description: 'La discussion privée du foyer', route: '/messages' },

  // ---- Cuisine
  { id: 'menu', name: 'Menu', emoji: '🍽️', color: C.orange, group: 'Cuisine', description: 'Repas de la semaine vers la liste de courses', route: '/repas', defaultOn: true },
  { id: 'recettes', name: 'Recettes', emoji: '📖', color: C.rouge, group: 'Cuisine', description: 'Le carnet de recettes du foyer', route: '/recettes', defaultOn: true },
  { id: 'frigo', name: 'Au frigo', emoji: '🧊', color: C.ciel, group: 'Cuisine', description: 'Dates de péremption, anti-gaspi', route: '/frigo', defaultOn: true },
  {
    id: 'cave', name: 'Cave à vin', emoji: '🍷', color: C.rose, group: 'Cuisine', description: 'Bouteilles, emplacements et garde', route: '/m/cave',
    collection: {
      singular: 'bouteille', title: 'nom', groupBy: 'couleur', empty: 'Aucune bouteille en cave.',
      fields: [
        { id: 'nom', label: 'Vin', type: 'text', required: true, placeholder: 'Château…' },
        { id: 'couleur', label: 'Couleur', type: 'select', options: ['Rouge', 'Blanc', 'Rosé', 'Effervescent', 'Liquoreux'], inList: true },
        { id: 'millesime', label: 'Millésime', type: 'number', inList: true },
        { id: 'appellation', label: 'Appellation / région', type: 'text', inList: true },
        { id: 'quantite', label: 'Bouteilles', type: 'number', inList: true },
        { id: 'emplacement', label: 'Emplacement', type: 'text', placeholder: 'Casier 2, étagère du bas' },
        { id: 'apogee', label: 'À boire à partir de', type: 'date', remind: 'À boire' },
        { id: 'prix', label: 'Prix', type: 'money' },
        { id: 'note', label: 'Note', type: 'rating' },
        { id: 'accords', label: 'Accords, commentaires', type: 'textarea' },
      ],
    },
  },

  // ---- Argent
  { id: 'budget', name: 'Budget', emoji: '💶', color: C.vert, group: 'Argent', description: 'Ce qu’il reste jusqu’à la fin du mois', route: '/budget', defaultOn: true },
  { id: 'ardoise', name: 'Ardoise', emoji: '🧾', color: C.ardoise, group: 'Argent', description: 'Qui a payé quoi, qui doit combien', route: '/ardoise' },
  {
    id: 'fidelite', name: 'Fidélité', emoji: '💳', color: C.violet, group: 'Argent', description: 'Les cartes de magasin, code-barres en grand', route: '/m/fidelite',
    collection: {
      singular: 'carte', title: 'enseigne', empty: 'Aucune carte de fidélité.',
      fields: [
        { id: 'enseigne', label: 'Enseigne', type: 'text', required: true, placeholder: 'Carrefour, Leclerc, Decathlon…' },
        { id: 'numero', label: 'Numéro de carte (code-barres)', type: 'barcode', required: true },
        { id: 'titulaire', label: 'Titulaire', type: 'member', inList: true },
        { id: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
  },

  // ---- Maison
  {
    id: 'inventaire', name: 'Inventaire', emoji: '📦', color: C.brun, group: 'Maison', description: 'Où est rangé quoi, prêts et garanties', route: '/m/inventaire',
    collection: {
      singular: 'objet', title: 'nom', groupBy: 'categorie', empty: 'Rien d’inventorié pour l’instant.',
      fields: [
        { id: 'nom', label: 'Objet', type: 'text', required: true, placeholder: 'Perceuse' },
        { id: 'categorie', label: 'Catégorie', type: 'select', options: ['Bricolage', 'Cuisine', 'Électroménager', 'Multimédia', 'Vacances', 'Décorations', 'Jardin', 'Autre'] },
        { id: 'emplacement', label: 'Rangé où ?', type: 'text', inList: true, placeholder: 'Garage, étagère du haut' },
        { id: 'pretea', label: 'Prêté à', type: 'text', inList: true },
        { id: 'garantie', label: 'Garanti jusqu’au', type: 'date', remind: 'Fin de garantie' },
        { id: 'achat', label: 'Acheté le / chez', type: 'text' },
        { id: 'prix', label: 'Prix', type: 'money' },
        { id: 'photo', label: 'Photo ou facture', type: 'photo' },
        { id: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
  },
  {
    id: 'documents', name: 'Documents', emoji: '🗂️', color: C.ardoise, group: 'Maison', description: 'Papiers importants et dates d’expiration', route: '/m/documents',
    collection: {
      singular: 'document', title: 'nom', groupBy: 'dossier', empty: 'Aucun document.',
      fields: [
        { id: 'nom', label: 'Document', type: 'text', required: true, placeholder: 'Passeport de Léa' },
        { id: 'dossier', label: 'Dossier', type: 'select', options: ['Identité', 'Logement', 'Impôts', 'Santé', 'Assurances', 'École', 'Travail', 'Banque', 'Autre'] },
        { id: 'pour', label: 'Concerne', type: 'member', inList: true },
        { id: 'expire', label: 'Expire le', type: 'date', remind: 'Expiration' },
        { id: 'fichier', label: 'Photo du document', type: 'photo' },
        { id: 'numero', label: 'Numéro / référence', type: 'text' },
        { id: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
  },
  {
    id: 'prestataires', name: 'Prestataires', emoji: '🧰', color: C.orange, group: 'Maison', description: 'Plombier, médecin, nounou : appeler d’un geste', route: '/m/prestataires',
    collection: {
      singular: 'contact', title: 'nom', groupBy: 'metier', empty: 'Aucun prestataire.',
      fields: [
        { id: 'nom', label: 'Nom', type: 'text', required: true },
        { id: 'metier', label: 'Métier', type: 'select', options: ['Santé', 'Garde d’enfants', 'Artisan', 'Garage', 'Administration', 'École', 'Autre'], inList: true },
        { id: 'telephone', label: 'Téléphone', type: 'phone' },
        { id: 'email', label: 'E-mail', type: 'email' },
        { id: 'adresse', label: 'Adresse', type: 'address' },
        { id: 'site', label: 'Site / prise de rendez-vous', type: 'url' },
        { id: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
  },
  {
    id: 'vehicules', name: 'Véhicules', emoji: '🚗', color: C.rouge, group: 'Maison', description: 'Contrôle technique, assurance et entretien', route: '/m/vehicules',
    collection: {
      singular: 'véhicule', title: 'nom', empty: 'Aucun véhicule.',
      logs: { label: 'Carnet d’entretien', types: ['Entretien', 'Réparation', 'Pneus', 'Plein', 'Contrôle technique', 'Autre'], withAmount: true, withNext: true },
      fields: [
        { id: 'nom', label: 'Nom', type: 'text', required: true, placeholder: 'Clio de Maman' },
        { id: 'type', label: 'Type', type: 'select', options: ['Voiture', 'Moto', 'Vélo', 'Camping-car', 'Autre'], inList: true },
        { id: 'immat', label: 'Immatriculation', type: 'text', inList: true },
        { id: 'ct', label: 'Prochain contrôle technique', type: 'date', remind: 'Contrôle technique' },
        { id: 'assurance', label: 'Échéance assurance', type: 'date', remind: 'Assurance' },
        { id: 'km', label: 'Kilométrage', type: 'number' },
        { id: 'notes', label: 'Notes (pneus, huile…)', type: 'textarea' },
      ],
    },
  },
  {
    id: 'exterieur', name: 'Jardin', emoji: '🌿', color: C.olive, group: 'Maison', description: 'Plantes, arrosage, taille, piscine', route: '/m/exterieur',
    collection: {
      singular: 'plante', title: 'nom', groupBy: 'zone', empty: 'Aucune plante.',
      logs: { label: 'Entretien', types: ['Arrosage', 'Taille', 'Engrais', 'Traitement', 'Rempotage', 'Piscine : relevé'], withNext: true, quick: 'Arrosage' },
      fields: [
        { id: 'nom', label: 'Plante / équipement', type: 'text', required: true, placeholder: 'Rosier, potager, piscine…' },
        { id: 'zone', label: 'Où', type: 'select', options: ['Jardin', 'Potager', 'Terrasse', 'Intérieur', 'Piscine'] },
        { id: 'exposition', label: 'Exposition', type: 'select', options: ['Soleil', 'Mi-ombre', 'Ombre'], inList: true },
        { id: 'arrosage', label: 'Arroser tous les … jours', type: 'number', inList: true },
        { id: 'taille', label: 'Mois de taille / traitement', type: 'text' },
        { id: 'photo', label: 'Photo', type: 'photo' },
        { id: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
  },

  // ---- Famille
  { id: 'anniversaires', name: 'Anniversaires', emoji: '🎂', color: C.rose, group: 'Famille', description: 'Famille et amis, âge et compte à rebours', route: '/anniversaires', defaultOn: true },
  {
    id: 'cadeaux', name: 'Cadeaux', emoji: '🎁', color: C.rouge, group: 'Famille', description: 'Idées cadeaux par proche, sans doublon', route: '/m/cadeaux',
    collection: {
      singular: 'idée', title: 'idee', groupBy: 'statut', empty: 'Aucune idée cadeau.',
      fields: [
        { id: 'idee', label: 'Idée', type: 'text', required: true },
        { id: 'pour', label: 'Pour qui', type: 'text', inList: true, placeholder: 'Mamie, Hugo…' },
        { id: 'occasion', label: 'Occasion', type: 'select', options: ['Anniversaire', 'Noël', 'Fête des mères', 'Fête des pères', 'Autre'], inList: true },
        { id: 'statut', label: 'Statut', type: 'select', options: ['Idée', 'Réservé', 'Acheté', 'Offert'] },
        { id: 'prix', label: 'Prix', type: 'money', inList: true },
        { id: 'lien', label: 'Lien', type: 'url' },
        { id: 'parqui', label: 'Qui s’en occupe', type: 'member' },
        { id: 'photo', label: 'Photo', type: 'photo' },
      ],
    },
  },
  { id: 'pere-noel', name: 'Père Noël secret', emoji: '🎅', color: C.rouge, group: 'Famille', description: 'Tirage au sort des cadeaux, un lien secret par personne', route: '/pere-noel' },
  {
    id: 'animaux', name: 'Animaux', emoji: '🐾', color: C.brun, group: 'Famille', description: 'Carnet de santé, vaccins et rappels', route: '/m/animaux',
    collection: {
      singular: 'animal', title: 'nom', empty: 'Aucun animal.',
      logs: { label: 'Carnet de santé', types: ['Vaccin', 'Vermifuge', 'Antipuces', 'Vétérinaire', 'Toilettage', 'Achat nourriture', 'Autre'], withAmount: true, withNext: true },
      fields: [
        { id: 'nom', label: 'Nom', type: 'text', required: true },
        { id: 'espece', label: 'Espèce', type: 'select', options: ['Chien', 'Chat', 'Lapin', 'Oiseau', 'Poisson', 'Rongeur', 'Autre'], inList: true },
        { id: 'race', label: 'Race', type: 'text', inList: true },
        { id: 'naissance', label: 'Date de naissance', type: 'date' },
        { id: 'puce', label: 'N° de puce / tatouage', type: 'text' },
        { id: 'veto', label: 'Vétérinaire', type: 'text' },
        { id: 'nourriture', label: 'Nourriture habituelle', type: 'text' },
        { id: 'photo', label: 'Photo', type: 'photo' },
        { id: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
  },
  { id: 'bebe', name: 'Bébé', emoji: '🍼', color: C.ciel, group: 'Famille', description: 'Tétées, biberons, couches et siestes', route: '/bebe' },
  {
    id: 'dressing', name: 'Dressing', emoji: '👕', color: C.violet, group: 'Famille', description: 'Tailles et pointures de chacun', route: '/m/dressing',
    collection: {
      singular: 'vêtement', title: 'nom', groupBy: 'categorie', empty: 'Aucun vêtement noté.',
      fields: [
        { id: 'nom', label: 'Vêtement', type: 'text', required: true, placeholder: 'Baskets blanches' },
        { id: 'pour', label: 'À qui', type: 'member', inList: true },
        { id: 'categorie', label: 'Catégorie', type: 'select', options: ['Hauts', 'Bas', 'Robes', 'Manteaux', 'Chaussures', 'Sous-vêtements', 'Accessoires'] },
        { id: 'taille', label: 'Taille / pointure', type: 'text', inList: true },
        { id: 'saison', label: 'Saison', type: 'select', options: ['Toutes', 'Printemps-été', 'Automne-hiver'] },
        { id: 'photo', label: 'Photo', type: 'photo' },
      ],
    },
  },

  // ---- Sorties et projets
  {
    id: 'adresses', name: 'Adresses', emoji: '📍', color: C.rouge, group: 'Sorties et projets', description: 'Restos, parcs et lieux préférés', route: '/m/adresses',
    collection: {
      singular: 'adresse', title: 'nom', groupBy: 'categorie', empty: 'Aucune adresse.',
      fields: [
        { id: 'nom', label: 'Nom', type: 'text', required: true },
        { id: 'categorie', label: 'Catégorie', type: 'select', options: ['Restaurant', 'Café', 'Parc', 'Musée', 'Boutique', 'Activité enfants', 'Autre'] },
        { id: 'adresse', label: 'Adresse', type: 'address' },
        { id: 'telephone', label: 'Téléphone', type: 'phone' },
        { id: 'site', label: 'Site', type: 'url' },
        { id: 'visite', label: 'Déjà visité', type: 'bool', inList: true },
        { id: 'note', label: 'Note', type: 'rating', inList: true },
        { id: 'notes', label: 'Commentaires', type: 'textarea' },
      ],
    },
  },
  {
    id: 'voyages', name: 'Voyages', emoji: '✈️', color: C.ciel, group: 'Sorties et projets', description: 'Compte à rebours, valise et budget', route: '/m/voyages',
    collection: {
      singular: 'voyage', title: 'destination', countdown: 'depart', empty: 'Aucun voyage prévu.',
      fields: [
        { id: 'destination', label: 'Destination', type: 'text', required: true },
        { id: 'depart', label: 'Départ', type: 'date', inList: true },
        { id: 'retour', label: 'Retour', type: 'date' },
        { id: 'qui', label: 'Qui part', type: 'members' },
        { id: 'hebergement', label: 'Hébergement', type: 'address' },
        { id: 'budget', label: 'Budget prévu', type: 'money' },
        { id: 'valise', label: 'Valise et choses à faire', type: 'checklist' },
        { id: 'notes', label: 'Notes (billets, réservations…)', type: 'textarea' },
      ],
    },
  },
  {
    id: 'projets', name: 'Projets', emoji: '🎯', color: C.jaune, group: 'Sorties et projets', description: 'Fête, travaux : étapes, budget, jour J', route: '/m/projets',
    collection: {
      singular: 'projet', title: 'nom', countdown: 'date', empty: 'Aucun projet en cours.',
      fields: [
        { id: 'nom', label: 'Projet', type: 'text', required: true, placeholder: 'Anniversaire de Léa, salle de bain…' },
        { id: 'date', label: 'Jour J', type: 'date', inList: true },
        { id: 'qui', label: 'Participants', type: 'members' },
        { id: 'budget', label: 'Budget', type: 'money' },
        { id: 'etapes', label: 'Étapes', type: 'checklist' },
        { id: 'notes', label: 'Notes', type: 'textarea' },
      ],
    },
  },
];

export const GROUPS: ModuleDef['group'][] = ['Quotidien', 'Cuisine', 'Argent', 'Maison', 'Famille', 'Sorties et projets'];

export function moduleById(id: string): ModuleDef | undefined {
  return MODULES.find((m) => m.id === id);
}

export const DEFAULT_ENABLED = MODULES.filter((m) => m.defaultOn).map((m) => m.id);
export const SETTINGS_ID = '00000000-0000-4000-8000-000000000002';
