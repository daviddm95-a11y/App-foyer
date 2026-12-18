export type Kind =
  | 'member' | 'list' | 'item' | 'task' | 'event' | 'recipe' | 'meal' | 'expense'
  | 'entry' | 'log' | 'food' | 'bin' | 'note' | 'baby' | 'message' | 'budget' | 'settings';

export interface Rec<T = unknown> {
  id: string;
  kind: Kind;
  data: T;
  updated_at: string; // horodatage client, sert à « la dernière modification gagne »
  deleted: boolean;
}

export interface Member {
  name: string;
  color: string;
  birthday?: string; // AAAA-MM-JJ
}

export interface ShoppingList {
  name: string;
  order: number;
}

export interface Item {
  listId: string;
  name: string;
  qty?: string;
  aisle: string;
  done: boolean;
  doneAt?: string;
  addedBy?: string;
}

export type Repeat =
  | { type: 'none' }
  | { type: 'daily'; every: number }
  | { type: 'weekly'; every: number; days: number[] } // 0 = lundi … 6 = dimanche
  | { type: 'monthly'; every: number }
  | { type: 'after'; days: number }; // N jours après la dernière réalisation

export interface Task {
  title: string;
  assignee?: string; // ancien champ (un seul responsable), conservé pour compatibilité
  assignees?: string[];
  category?: string;
  rotate?: boolean; // chacun son tour parmi les responsables
  due?: string; // AAAA-MM-JJ
  repeat: Repeat;
  done: boolean;
  history: { date: string; by?: string }[];
  notes?: string;
}

export interface CalEvent {
  title: string;
  date: string; // AAAA-MM-JJ
  time?: string; // HH:MM
  endTime?: string;
  members: string[];
  repeat: 'none' | 'weekly' | 'monthly' | 'yearly';
  notes?: string;
}

export interface Ingredient {
  name: string;
  qty?: string;
}

export interface Recipe {
  title: string;
  servings: number;
  prepMin?: number;
  cookMin?: number;
  ingredients: Ingredient[];
  steps: string[];
  tags: string[];
  source?: string;
}

export type MealSlot = 'matin' | 'midi' | 'gouter' | 'soir';

export interface Meal {
  date: string;
  slot: MealSlot;
  recipeId?: string;
  text?: string;
  servings?: number;
}

export interface Expense {
  label: string;
  amount: number; // en euros, positif = dépense ; négatif = revenu ponctuel
  date: string;
  paidBy?: string; // id de membre
  category: string;
  split: string[]; // membres concernés
  shares?: Record<string, number>; // parts personnalisées (montants en euros) pour l'ardoise
  ardoise?: boolean; // compte dans « qui doit quoi »
}

/** Entrée d'un module « collection » (animaux, véhicules, inventaire…). */
export interface Entry {
  module: string;
  [field: string]: unknown;
}

/** Historique rattaché à une entrée (vaccin, entretien, arrosage…). */
export interface LogEntry {
  module: string;
  parentId: string;
  date: string;
  type: string;
  note?: string;
  amount?: number;
  next?: string; // prochaine échéance (rappel)
  by?: string;
}

export type FoodPlace = 'Frigo' | 'Congélateur' | 'Placard';

export interface Food {
  name: string;
  qty?: string;
  place: FoodPlace;
  expires?: string;
  addedAt: string;
}

export interface Bin {
  name: string;
  color: string;
  days: number[]; // 0 = lundi
  every: number; // toutes les N semaines
  start: string; // une date de collecte de référence
  skip?: string[]; // dates annulées
  extra?: string[]; // dates exceptionnelles
}

export interface Note {
  title: string;
  body: string;
  pinned?: boolean;
  color?: string;
  by?: string;
}

export type BabyKind = 'tetee' | 'biberon' | 'couche' | 'sommeil' | 'repas' | 'soin';

export interface BabyEvent {
  baby: string; // id de membre
  type: BabyKind;
  start: string; // ISO date-heure
  end?: string; // ISO (tétée, sommeil) ; absent = en cours
  side?: 'G' | 'D';
  ml?: number;
  diaper?: 'pipi' | 'selles' | 'les deux';
  note?: string;
  by?: string;
}

export interface Message {
  text: string;
  by?: string; // id de membre
  at: string; // ISO
}

export interface BudgetLine {
  label: string;
  type: 'revenu' | 'charge' | 'epargne' | 'enveloppe';
  amount: number; // par mois
  category?: string; // pour les enveloppes
}

export interface ModuleSettings {
  enabled: string[];
}
