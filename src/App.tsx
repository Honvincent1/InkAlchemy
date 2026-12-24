import { useEffect, useState } from "react";
import { BookStudio } from "./components/BookStudio";
import { CitationsView } from "./components/CitationsView";
import { CompareView } from "./components/CompareView";
import { GrammarView } from "./components/GrammarView";
import { HistoryView } from "./components/HistoryView";
import { ParaphraseWorkbench } from "./components/ParaphraseWorkbench";
import { SummarizeView } from "./components/SummarizeView";
import { TopBar } from "./components/TopBar";
import { TranslateView } from "./components/TranslateView";
import {
  type AppView,
  type BookProject,
  type CitationEntry,
  type HistoryItem,
  type ParaphraseResult,
  type RewriteMode,
  type SynonymLevel,
  type WordLevel,
} from "./types";
import {
  loadBooks,
  loadCitations,
  loadHistory,
  loadTheme,
  prependHistoryItem,
  saveBooks,
  saveCitations,
  saveHistory,
  saveTheme,
} from "./utils/storage";

export default function App() {
  const [activeView, setActiveView] = useState<AppView>("paraphrase");
  const [theme, setTheme] = useState<"light" | "dark">(() => loadTheme());

  const [inputText, setInputText] = useState("");
  const [outputText, setOutputText] = useState("");
  const [mode, setMode] = useState<RewriteMode>("Standard");
  const [customTone, setCustomTone] = useState("");
  const [wordLevel, setWordLevel] = useState<WordLevel>("Any");
  const [synonymLevel, setSynonymLevel] = useState<SynonymLevel>(2);
  const [frozenWords, setFrozenWords] = useState<string[]>([]);
  const [result, setResult] = useState<ParaphraseResult | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());

  const [books, setBooks] = useState<BookProject[]>(() => loadBooks());
  const [activeBookId, setActiveBookId] = useState<string>(() => loadBooks()[0]?.id ?? "");
  const [citations, setCitations] = useState<CitationEntry[]>(() => loadCitations());

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    saveTheme(theme);
  }, [theme]);

  useEffect(() => {
    saveBooks(books);
  }, [books]);

  useEffect(() => {
    saveCitations(citations);
  }, [citations]);

  function handleToggleTheme() {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }

  function handleNewDraft() {
    setInputText("");
    setOutputText("");
    setResult(null);
    setActiveView("paraphrase");
  }

  function addHistory(entry: Omit<HistoryItem, "id" | "createdAt">) {
    setHistory((prev) => prependHistoryItem(prev, entry));
  }

  function handleDeleteHistory(id: string) {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveHistory(next);
      return next;
    });
  }

  function handleClearHistory() {
    setHistory([]);
    saveHistory([]);
  }

  function handleRestoreHistory(item: HistoryItem) {
    setInputText(item.originalText);
    setOutputText(item.resultText);
    setResult(null);
    if (item.synonymLevel) setSynonymLevel(item.synonymLevel);
    if (item.wordLevel) setWordLevel(item.wordLevel);
    if (item.customTone) {
      setMode("Custom");
      setCustomTone(item.customTone);
    } else if (
      item.kind === "paraphrase" &&
      ["Standard", "Fluency", "Formal", "Academic", "Simple", "Creative", "Expand", "Shorten", "Friendly"].includes(
        item.mode
      )
    ) {
      setMode(item.mode as RewriteMode);
    }
    setActiveView("paraphrase");
  }

  function handleOpenCompareInEditor(original: string, rewritten: string, nextMode: RewriteMode) {
    setInputText(original);
    setOutputText(rewritten);
    setMode(nextMode);
    setResult(null);
    setActiveView("paraphrase");
  }

  function handleSendBookSelectionToParaphraser(
    text: string,
    nextMode: RewriteMode,
    nextWordLevel: WordLevel
  ) {
    setInputText(text);
    setOutputText("");
    setMode(nextMode);
    setWordLevel(nextWordLevel);
    setResult(null);
    setActiveView("paraphrase");
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f5f6] text-[#14171a] transition-colors duration-150 dark:bg-[#0d100f] dark:text-[#eef1ef]">
      <TopBar activeView={activeView} onSelectView={setActiveView} onNewDraft={handleNewDraft} />

      <main className="flex-1">
        {activeView === "paraphrase" && (
          <ParaphraseWorkbench
            inputText={inputText}
            setInputText={setInputText}
            outputText={outputText}
            setOutputText={setOutputText}
            mode={mode}
            setMode={setMode}
            customTone={customTone}
            setCustomTone={setCustomTone}
            wordLevel={wordLevel}
            setWordLevel={setWordLevel}
            synonymLevel={synonymLevel}
            setSynonymLevel={setSynonymLevel}
            frozenWords={frozenWords}
            setFrozenWords={setFrozenWords}
            result={result}
            setResult={setResult}
            onSaveHistory={(entry) => addHistory({ ...entry, kind: "paraphrase" })}
            theme={theme}
            onToggleTheme={handleToggleTheme}
          />
        )}

        {activeView === "grammar" && (
          <GrammarView
            sharedText={inputText}
            setSharedText={setInputText}
            onSaveHistory={(entry) => addHistory({ ...entry, kind: "paraphrase" })}
          />
        )}

        {activeView === "translate" && (
          <TranslateView
            sharedText={inputText}
            setSharedText={setInputText}
            wordLevel={wordLevel}
            setWordLevel={setWordLevel}
            onSaveHistory={(entry) => addHistory({ ...entry, kind: "paraphrase" })}
          />
        )}

        {activeView === "book" && (
          <BookStudio
            books={books}
            setBooks={setBooks}
            activeBookId={activeBookId}
            setActiveBookId={setActiveBookId}
            onSendToParaphraser={handleSendBookSelectionToParaphraser}
            onSaveHistory={(entry) => addHistory({ ...entry, kind: "book" })}
          />
        )}

        {activeView === "compare" && (
          <CompareView
            sharedText={inputText}
            setSharedText={setInputText}
            wordLevel={wordLevel}
            setWordLevel={setWordLevel}
            synonymLevel={synonymLevel}
            setSynonymLevel={setSynonymLevel}
            onOpenInEditor={handleOpenCompareInEditor}
            onSaveHistory={(entry) => addHistory({ ...entry, kind: "compare" })}
          />
        )}

        {activeView === "summarize" && (
          <SummarizeView
            sharedText={inputText}
            setSharedText={setInputText}
            onSaveHistory={(entry) => addHistory({ ...entry, kind: "summarize" })}
          />
        )}

        {activeView === "citations" && (
          <CitationsView citations={citations} setCitations={setCitations} />
        )}

        {activeView === "history" && (
          <HistoryView
            items={history}
            onRestore={handleRestoreHistory}
            onDelete={handleDeleteHistory}
            onClearAll={handleClearHistory}
          />
        )}
      </main>

      <footer className="border-t border-[#e6e8ea] py-4 dark:border-[#1f2622]">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 text-xs text-[#6e7780] sm:px-6 lg:px-8 dark:text-[#7f8b84]">
          <span>InkAlchemy</span>
          <span>Drafts, books, citations, and history are saved locally in your browser.</span>
        </div>
      </footer>
    </div>
  );
}
