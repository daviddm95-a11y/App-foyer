export type Kind = 'member' | 'list' | 'item' | 'task' | 'event' | 'recipe' | 'meal' | 'expense';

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
  assignee?: string; // id de membre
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

export type MealSlot = 'midi' | 'soir';

export interface Meal {
  date: string;
  slot: MealSlot;
  recipeId?: string;
  text?: string;
  servings?: number;
}

export interface Expense {
  label: string;
  amount: number; // en euros
  date: string;
  paidBy?: string; // id de membre
  category: string;
  split: string[]; // membres concernés
}
