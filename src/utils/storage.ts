import { DEFAULT_BOOK_PROJECT, type BookProject, type CitationEntry, type HistoryItem } from "../types";

const HISTORY_KEY = "reword_history_v1";
const THEME_KEY = "reword_theme";
const BOOKS_KEY = "reword_books_v1";
const CITATIONS_KEY = "reword_citations_v1";
const MAX_HISTORY = 50;

export function loadHistory(): HistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHistory(items: HistoryItem[]): void {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, MAX_HISTORY)));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function prependHistoryItem(
  current: HistoryItem[],
  item: Omit<HistoryItem, "id" | "createdAt">
): HistoryItem[] {
  const nextItem: HistoryItem = {
    ...item,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: Date.now(),
  };
  const updated = [nextItem, ...current].slice(0, MAX_HISTORY);
  saveHistory(updated);
  return updated;
}

export function loadTheme(): "light" | "dark" {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "dark" || stored === "light") return stored;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

export function saveTheme(theme: "light" | "dark"): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage errors
  }
}

export function loadBooks(): BookProject[] {
  try {
    const raw = localStorage.getItem(BOOKS_KEY);
    if (!raw) return [DEFAULT_BOOK_PROJECT];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed as BookProject[];
    return [DEFAULT_BOOK_PROJECT];
  } catch {
    return [DEFAULT_BOOK_PROJECT];
  }
}

export function saveBooks(books: BookProject[]): void {
  try {
    localStorage.setItem(BOOKS_KEY, JSON.stringify(books));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCitations(): CitationEntry[] {
  try {
    const raw = localStorage.getItem(CITATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CitationEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveCitations(items: CitationEntry[]): void {
  try {
    localStorage.setItem(CITATIONS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota errors
  }
}
