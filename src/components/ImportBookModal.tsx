import { useMemo, useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import { BOOK_GENRES, WORD_LEVELS, type BookChapter, type WordLevel } from "../types";
import { splitManuscriptIntoChapters } from "../utils/bookImport";
import { getTextStats } from "../utils/text";

interface ImportBookModalProps {
  onClose: () => void;
  onImportAsNewBook: (payload: {
    title: string;
    genre: string;
    wordLevel: WordLevel;
    chapters: BookChapter[];
  }) => void;
}

export function ImportBookModal({ onClose, onImportAsNewBook }: ImportBookModalProps) {
  const [rawText, setRawText] = useState("");
  const [title, setTitle] = useState("");
  const [genre, setGenre] = useState(BOOK_GENRES[7]);
  const [wordLevel, setWordLevel] = useState<WordLevel>("Everyday");
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const preview = useMemo(() => {
    if (!rawText.trim()) return null;
    return splitManuscriptIntoChapters(rawText);
  }, [rawText]);

  const totalWords = useMemo(() => {
    if (!preview) return 0;
    return preview.chapters.reduce((sum, ch) => sum + getTextStats(ch.content).words, 0);
  }, [preview]);

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError("Please upload a .txt or .md manuscript under 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setRawText(reader.result);
        setError(null);
        if (!title.trim()) {
          const base = file.name.replace(/\.(txt|md|markdown)$/i, "").replace(/[_-]+/g, " ").trim();
          if (base) setTitle(base);
        }
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!preview || totalWords === 0) {
      setError("Paste your book text or upload a manuscript file first.");
      return;
    }
    const finalTitle =
      title.trim() || preview.detectedTitle || "Imported Book";
    onImportAsNewBook({
      title: finalTitle,
      genre,
      wordLevel,
      chapters: preview.chapters,
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Import an existing book"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#dfe2e5] bg-white shadow-xl dark:border-[#2c3530] dark:bg-[#141917]">
        <div className="flex items-center justify-between border-b border-[#eceef0] px-5 py-3.5 dark:border-[#242c28]">
          <div>
            <h2 className="font-display text-base font-semibold text-[#14171a] dark:text-[#eef1ef]">
              Import an existing book
            </h2>
            <p className="text-xs text-[#667079] dark:text-[#8f9b94]">
              Upload a .txt or .md file, or paste your manuscript. Chapters are detected automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import dialog"
            className="rounded-lg p-1.5 text-[#667079] hover:bg-[#f2f4f5] hover:text-[#14171a] dark:text-[#98a39d] dark:hover:bg-[#222a26]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-4 overflow-y-auto p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-1">
              <label htmlFor="import-title" className="mb-1 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]">
                Book title
              </label>
              <input
                id="import-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={preview?.detectedTitle || "My Book"}
                className="w-full rounded-lg border border-[#d6dade] bg-white px-3 py-1.5 text-xs text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#eef1ef]"
              />
            </div>

            <div>
              <label htmlFor="import-genre" className="mb-1 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]">
                Genre
              </label>
              <select
                id="import-genre"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="w-full rounded-lg border border-[#d6dade] bg-white px-2.5 py-1.5 text-xs text-[#14171a] dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#eef1ef]"
              >
                {BOOK_GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="import-word-level" className="mb-1 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]">
                Target word level
              </label>
              <select
                id="import-word-level"
                value={wordLevel}
                onChange={(e) => setWordLevel(e.target.value as WordLevel)}
                className="w-full rounded-lg border border-[#d6dade] bg-white px-2.5 py-1.5 text-xs text-[#14171a] dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#eef1ef]"
              >
                {WORD_LEVELS.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="import-body" className="text-xs font-medium text-[#495057] dark:text-[#b2bdb7]">
                Manuscript text
              </label>
              <div>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".txt,.md,.markdown,text/plain,text/markdown"
                  className="hidden"
                  onChange={handleFile}
                />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex items-center gap-1.5 rounded-lg border border-[#d6dade] bg-white px-2.5 py-1 text-xs font-medium text-[#14171a] hover:bg-[#f6f7f8] dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#eef1ef] dark:hover:bg-[#222a26]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload .txt / .md</span>
                </button>
              </div>
            </div>

            <textarea
              id="import-body"
              rows={9}
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
                setError(null);
              }}
              placeholder={"Chapter 1: Opening\n\nPaste your already written book or draft here...\n\nChapter 2: Next Section\n\nHeadings like 'Chapter 1', 'Part I', or '# Heading' split chapters automatically."}
              className="w-full resize-y rounded-xl border border-[#d6dade] bg-[#fafbfb] px-3.5 py-3 text-xs leading-relaxed text-[#14171a] placeholder:text-[#8d969f] focus:border-[#146c43] focus:bg-white focus:outline-none dark:border-[#2d3631] dark:bg-[#111614] dark:text-[#eef1ef] dark:focus:bg-[#171d1a]"
            />
          </div>

          {preview && preview.chapters.length > 0 && (
            <div className="rounded-xl border border-[#dfe2e5] bg-[#fafbfb] p-3.5 dark:border-[#262f2a] dark:bg-[#111614]">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#14171a] dark:text-[#eef1ef]">
                  Detected {preview.chapters.length}{" "}
                  {preview.chapters.length === 1 ? "chapter" : "chapters"}
                </span>
                <span className="font-mono text-[#667079] tabular-nums dark:text-[#8f9b94]">
                  {totalWords.toLocaleString()} words total
                </span>
              </div>
              <div className="max-h-32 space-y-1 overflow-y-auto">
                {preview.chapters.map((ch) => (
                  <div
                    key={ch.id}
                    className="flex items-center justify-between gap-3 text-xs text-[#4f565e] dark:text-[#a8b4ad]"
                  >
                    <span className="truncate">{ch.title}</span>
                    <span className="shrink-0 font-mono text-[11px] text-[#667079] tabular-nums dark:text-[#8f9b94]">
                      {getTextStats(ch.content).words.toLocaleString()} w
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-[#f5c2c0] bg-[#fef3f2] px-3 py-2 text-xs text-[#b42318] dark:border-[#5b2a27] dark:bg-[#2a1716] dark:text-[#fda29b]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-[#eceef0] pt-3 dark:border-[#242c28]">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[#dfe2e5] bg-white px-4 py-2 text-xs font-medium text-[#495057] hover:bg-[#f6f7f8] dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#c7d0cb]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!rawText.trim()}
              className="rounded-lg bg-[#146c43] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0f5334] disabled:opacity-50 dark:bg-[#2a8a59] dark:hover:bg-[#339f68]"
            >
              Import into Book Studio
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
