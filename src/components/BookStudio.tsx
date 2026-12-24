import { useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Loader2,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Square,
  Trash2,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import {
  BOOK_GENRES,
  HUMANIZE_GOALS,
  HUMANIZE_STRENGTHS,
  REWRITE_MODES,
  WORD_LEVELS,
  type BookChapter,
  type BookEditResult,
  type BookEditType,
  type BookOutlineItem,
  type BookProject,
  type HumanizeGoal,
  type HumanizeResult,
  type HumanizeStrength,
  type RewriteMode,
  type WordLevel,
} from "../types";
import { chunkChapterText } from "../utils/bookImport";
import {
  computeChangePercent,
  computeWordDiff,
  downloadTextFile,
  formatReadingTime,
  getTextStats,
} from "../utils/text";
import { ImportBookModal } from "./ImportBookModal";

type AssistantTab = "humanize" | "write" | "edit" | "outline" | "notes";
type CanvasViewMode = "current" | "compare" | "original" | "diff";

const EDIT_TYPES: BookEditType[] = [
  "Line Edit",
  "Copy Edit",
  "Dialogue Polish",
  "Expand Scene",
  "Tighten Prose",
  "Tone & Style Rewrite",
];

const POV_OPTIONS: BookProject["pov"][] = [
  "First person",
  "Third person limited",
  "Third person omniscient",
  "Second person",
];

const TENSE_OPTIONS: BookProject["tense"][] = ["Past tense", "Present tense"];

interface BatchProgress {
  active: boolean;
  totalChapters: number;
  completedChapters: number;
  currentChapterTitle: string;
  chapterStatus: Record<string, "pending" | "working" | "done" | "error">;
  errorMessage?: string;
}

interface BookStudioProps {
  books: BookProject[];
  setBooks: (updater: (prev: BookProject[]) => BookProject[]) => void;
  activeBookId: string;
  setActiveBookId: (id: string) => void;
  onSendToParaphraser: (text: string, mode: RewriteMode, wordLevel: WordLevel) => void;
  onSaveHistory: (entry: {
    mode: string;
    wordLevel?: WordLevel;
    originalText: string;
    resultText: string;
    summaryNote?: string;
  }) => void;
}

export function BookStudio({
  books,
  setBooks,
  activeBookId,
  setActiveBookId,
  onSendToParaphraser,
  onSaveHistory,
}: BookStudioProps) {
  const book = books.find((b) => b.id === activeBookId) ?? books[0];
  const [activeChapterId, setActiveChapterId] = useState<string>(book.chapters[0]?.id ?? "");
  const chapter = book.chapters.find((c) => c.id === activeChapterId) ?? book.chapters[0];

  const [assistantTab, setAssistantTab] = useState<AssistantTab>("humanize");
  const [canvasView, setCanvasView] = useState<CanvasViewMode>("current");
  const [useSerif, setUseSerif] = useState(true);
  const [showSettings, setShowSettings] = useState(false);
  const [showNewBook, setShowNewBook] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  // New book form
  const [newTitle, setNewTitle] = useState("");
  const [newGenre, setNewGenre] = useState(BOOK_GENRES[0]);
  const [newPov, setNewPov] = useState<BookProject["pov"]>("Third person limited");
  const [newTense, setNewTense] = useState<BookProject["tense"]>("Past tense");
  const [newWordLevel, setNewWordLevel] = useState<WordLevel>("Everyday");
  const [newPremise, setNewPremise] = useState("");

  // Humanize tab state
  const [humanizeGoal, setHumanizeGoal] = useState<HumanizeGoal>("Natural & Human");
  const [humanizeStrength, setHumanizeStrength] = useState<HumanizeStrength>("Balanced");
  const [humanizeTone, setHumanizeTone] = useState<RewriteMode>("Standard");
  const [humanizeWordLevel, setHumanizeWordLevel] = useState<WordLevel | "book">("book");
  const [voiceNote, setVoiceNote] = useState("");
  const [preserveFacts, setPreserveFacts] = useState(true);
  const [isHumanizing, setIsHumanizing] = useState(false);
  const [humanizeError, setHumanizeError] = useState<string | null>(null);
  const [chunkStatusText, setChunkStatusText] = useState<string | null>(null);
  const [batchProgress, setBatchProgress] = useState<BatchProgress | null>(null);
  const stopBatchRef = useRef(false);

  // Writer state
  const [writePrompt, setWritePrompt] = useState("");
  const [writeLength, setWriteLength] = useState<"short" | "medium" | "chapter">("medium");
  const [generatedDraft, setGeneratedDraft] = useState("");
  const [isWriting, setIsWriting] = useState(false);
  const [writeError, setWriteError] = useState<string | null>(null);
  const [copiedDraft, setCopiedDraft] = useState(false);

  // Editor state
  const [editType, setEditType] = useState<BookEditType>("Line Edit");
  const [editToneOverride, setEditToneOverride] = useState<RewriteMode | "book">("book");
  const [editWordLevelOverride, setEditWordLevelOverride] = useState<WordLevel | "book">("book");
  const [editResult, setEditResult] = useState<BookEditResult | null>(null);
  const [editSourceText, setEditSourceText] = useState("");
  const [editSourceIsSelection, setEditSourceIsSelection] = useState(false);
  const [appliedSuggestions, setAppliedSuggestions] = useState<Set<number>>(new Set());
  const [editSubTab, setEditSubTab] = useState<"suggestions" | "diff">("suggestions");
  const [isEditing, setIsEditing] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  // Outline state
  const [outlineCount, setOutlineCount] = useState(8);
  const [isOutlining, setIsOutlining] = useState(false);
  const [outlineError, setOutlineError] = useState<string | null>(null);

  // Selection & Undo
  const [selectedText, setSelectedText] = useState("");
  const [undoSnapshot, setUndoSnapshot] = useState<{ chapterId: string; content: string } | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const chapterStats = useMemo(() => getTextStats(chapter?.content ?? ""), [chapter?.content]);
  const originalStats = useMemo(
    () => getTextStats(chapter?.originalContent ?? ""),
    [chapter?.originalContent]
  );
  const humanizedChangePct = useMemo(
    () =>
      chapter?.originalContent && chapter.content
        ? computeChangePercent(chapter.originalContent, chapter.content)
        : 0,
    [chapter?.originalContent, chapter?.content]
  );

  const totalBookWords = useMemo(
    () => book.chapters.reduce((sum, ch) => sum + getTextStats(ch.content).words, 0),
    [book.chapters]
  );
  const humanizedChapterCount = useMemo(
    () => book.chapters.filter((ch) => Boolean(ch.humanizedAt)).length,
    [book.chapters]
  );
  const estimatedPages = Math.max(1, Math.ceil(totalBookWords / 250));

  const chapterDiffTokens = useMemo(() => {
    if (canvasView !== "diff" || !chapter?.originalContent) return [];
    return computeWordDiff(chapter.originalContent, chapter.content);
  }, [canvasView, chapter?.originalContent, chapter?.content]);

  const editorDiffTokens = useMemo(() => {
    if (editSubTab !== "diff" || !editResult || !editSourceText) return [];
    return computeWordDiff(editSourceText, editResult.revisedText);
  }, [editSubTab, editResult, editSourceText]);

  function updateBook(updater: (prev: BookProject) => BookProject) {
    setBooks((prev) =>
      prev.map((item) => (item.id === book.id ? { ...updater(item), updatedAt: Date.now() } : item))
    );
  }

  function updateChapter(targetId: string, patch: Partial<BookChapter>) {
    updateBook((prev) => ({
      ...prev,
      chapters: prev.chapters.map((c) =>
        c.id === targetId ? { ...c, ...patch, updatedAt: Date.now() } : c
      ),
    }));
  }

  function handleSelectBook(id: string) {
    setActiveBookId(id);
    const found = books.find((b) => b.id === id);
    if (found?.chapters[0]) setActiveChapterId(found.chapters[0].id);
    setEditResult(null);
    setGeneratedDraft("");
    setSelectedText("");
    setCanvasView("current");
  }

  function handleImportAsNewBook(payload: {
    title: string;
    genre: string;
    wordLevel: WordLevel;
    chapters: BookChapter[];
  }) {
    const created: BookProject = {
      id: `book-${Date.now()}`,
      title: payload.title,
      author: "Author Draft",
      genre: payload.genre,
      pov: "Third person limited",
      tense: "Past tense",
      tone: "Standard",
      wordLevel: payload.wordLevel,
      premise: "",
      notes: "",
      outline: [],
      chapters: payload.chapters,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setBooks((prev) => [created, ...prev]);
    setActiveBookId(created.id);
    setActiveChapterId(payload.chapters[0]?.id ?? "");
    setShowImportModal(false);
    setAssistantTab("humanize");
    setCanvasView("current");
  }

  function handleCreateBook(e: React.FormEvent) {
    e.preventDefault();
    const title = newTitle.trim() || "Untitled Manuscript";
    const firstChapterId = `ch-${Date.now()}`;
    const created: BookProject = {
      id: `book-${Date.now()}`,
      title,
      author: "Author Draft",
      genre: newGenre,
      pov: newPov,
      tense: newTense,
      tone:
        newGenre === "Business & Strategy" || newGenre === "Nonfiction / Self-Help"
          ? "Formal"
          : "Creative",
      wordLevel: newWordLevel,
      premise: newPremise.trim(),
      notes: "",
      outline: [],
      chapters: [
        {
          id: firstChapterId,
          title: "Chapter 1",
          summary: "",
          content: "",
          updatedAt: Date.now(),
        },
      ],
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    setBooks((prev) => [created, ...prev]);
    setActiveBookId(created.id);
    setActiveChapterId(firstChapterId);
    setNewTitle("");
    setNewPremise("");
    setShowNewBook(false);
    setEditResult(null);
    setGeneratedDraft("");
    setCanvasView("current");
  }

  function handleDeleteBook() {
    if (books.length <= 1) return;
    const remaining = books.filter((b) => b.id !== book.id);
    setBooks(() => remaining);
    setActiveBookId(remaining[0].id);
    setActiveChapterId(remaining[0].chapters[0]?.id ?? "");
    setShowSettings(false);
  }

  function handleAddChapter(prefill?: { title: string; summary?: string }) {
    const num = book.chapters.length + 1;
    const newCh: BookChapter = {
      id: `ch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: prefill?.title ?? `Chapter ${num}`,
      summary: prefill?.summary ?? "",
      content: "",
      updatedAt: Date.now(),
    };
    updateBook((prev) => ({ ...prev, chapters: [...prev.chapters, newCh] }));
    setActiveChapterId(newCh.id);
    setEditResult(null);
    setSelectedText("");
    setCanvasView("current");
  }

  function handleDeleteChapter(id: string) {
    if (book.chapters.length <= 1) return;
    const remaining = book.chapters.filter((c) => c.id !== id);
    updateBook((prev) => ({ ...prev, chapters: remaining }));
    if (activeChapterId === id) {
      setActiveChapterId(remaining[0].id);
    }
  }

  function handleMoveChapter(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= book.chapters.length) return;
    const copy = [...book.chapters];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    updateBook((prev) => ({ ...prev, chapters: copy }));
  }

  function captureSelection() {
    const el = textareaRef.current;
    if (!el) return;
    const slice = el.value.slice(el.selectionStart, el.selectionEnd).trim();
    setSelectedText(slice);
  }

  function pushUndo() {
    if (!chapter) return;
    setUndoSnapshot({ chapterId: chapter.id, content: chapter.content });
  }

  function handleUndo() {
    if (!undoSnapshot) return;
    updateChapter(undoSnapshot.chapterId, { content: undoSnapshot.content });
    setUndoSnapshot(null);
  }

  function handleRevertToOriginal() {
    if (!chapter?.originalContent) return;
    pushUndo();
    updateChapter(chapter.id, {
      content: chapter.originalContent,
      originalContent: undefined,
      humanizedAt: undefined,
      lastImprovements: undefined,
      lastReadabilityNote: undefined,
    });
    setCanvasView("current");
  }

  async function humanizeTextChunked(
    text: string,
    chapterTitle: string,
    onChunkProgress?: (idx: number, total: number) => void
  ): Promise<HumanizeResult> {
    const chunks = chunkChapterText(text, 5500);
    const activeWordLevel = humanizeWordLevel === "book" ? book.wordLevel : humanizeWordLevel;
    const rewrittenChunks: string[] = [];
    const improvementsSet = new Set<string>();
    let lastNote = "";

    for (let i = 0; i < chunks.length; i++) {
      onChunkProgress?.(i + 1, chunks.length);
      const res = await fetch("/api/book/humanize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: chunks[i],
          goal: humanizeGoal,
          strength: humanizeStrength,
          wordLevel: activeWordLevel,
          tone: humanizeTone,
          voiceNote,
          preserveFacts,
          genre: book.genre,
          chapterTitle,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to humanize this section.");
      }
      rewrittenChunks.push((data.humanizedText ?? "").trim());
      if (Array.isArray(data.improvements)) {
        for (const note of data.improvements) {
          if (typeof note === "string" && note.trim()) improvementsSet.add(note.trim());
        }
      }
      if (typeof data.readabilityNote === "string" && data.readabilityNote.trim()) {
        lastNote = data.readabilityNote.trim();
      }
    }

    return {
      humanizedText: rewrittenChunks.join("\n\n"),
      improvements: Array.from(improvementsSet).slice(0, 5),
      readabilityNote: lastNote,
    };
  }

  async function handleHumanizeChapter() {
    if (!chapter) return;
    const usingSelection = selectedText.length > 0;
    const targetText = usingSelection ? selectedText : chapter.content.trim();
    if (!targetText) {
      setHumanizeError("Write or import text into this chapter before humanizing.");
      return;
    }

    setHumanizeError(null);
    setIsHumanizing(true);
    setChunkStatusText(null);

    try {
      const outcome = await humanizeTextChunked(targetText, chapter.title, (idx, total) => {
        if (total > 1) {
          setChunkStatusText(`Part ${idx} of ${total}…`);
        }
      });

      const originalBackup = chapter.originalContent ?? chapter.content;
      pushUndo();

      if (usingSelection && chapter.content.includes(targetText)) {
        const pos = chapter.content.indexOf(targetText);
        const updated =
          chapter.content.slice(0, pos) +
          outcome.humanizedText +
          chapter.content.slice(pos + targetText.length);
        updateChapter(chapter.id, {
          content: updated,
          originalContent: originalBackup,
          humanizedAt: Date.now(),
          lastImprovements: outcome.improvements,
          lastReadabilityNote: outcome.readabilityNote,
        });
        setSelectedText("");
      } else {
        updateChapter(chapter.id, {
          content: outcome.humanizedText,
          originalContent: originalBackup,
          humanizedAt: Date.now(),
          lastImprovements: outcome.improvements,
          lastReadabilityNote: outcome.readabilityNote,
        });
        setCanvasView("compare");
      }

      onSaveHistory({
        mode: `Humanize (${humanizeGoal})`,
        wordLevel: humanizeWordLevel === "book" ? book.wordLevel : humanizeWordLevel,
        originalText: targetText,
        resultText: outcome.humanizedText,
        summaryNote: outcome.readabilityNote,
      });
    } catch (err) {
      setHumanizeError(err instanceof Error ? err.message : "Could not humanize chapter right now.");
    } finally {
      setIsHumanizing(false);
      setChunkStatusText(null);
    }
  }

  async function handleHumanizeEntireBook() {
    const nonEmptyChapters = book.chapters.filter((ch) => ch.content.trim().length > 0);
    if (nonEmptyChapters.length === 0) {
      setHumanizeError("Add or import chapter text first before humanizing the book.");
      return;
    }

    stopBatchRef.current = false;
    setHumanizeError(null);
    const initialStatus: BatchProgress["chapterStatus"] = {};
    for (const ch of nonEmptyChapters) initialStatus[ch.id] = "pending";

    setBatchProgress({
      active: true,
      totalChapters: nonEmptyChapters.length,
      completedChapters: 0,
      currentChapterTitle: nonEmptyChapters[0].title,
      chapterStatus: initialStatus,
    });

    let completed = 0;

    for (const ch of nonEmptyChapters) {
      if (stopBatchRef.current) break;

      setActiveChapterId(ch.id);
      setBatchProgress((prev) =>
        prev
          ? {
              ...prev,
              currentChapterTitle: ch.title,
              chapterStatus: { ...prev.chapterStatus, [ch.id]: "working" },
            }
          : prev
      );

      try {
        const sourceText = ch.originalContent ?? ch.content;
        const outcome = await humanizeTextChunked(sourceText, ch.title);
        updateChapter(ch.id, {
          content: outcome.humanizedText,
          originalContent: ch.originalContent ?? ch.content,
          humanizedAt: Date.now(),
          lastImprovements: outcome.improvements,
          lastReadabilityNote: outcome.readabilityNote,
        });
        completed++;
        setBatchProgress((prev) =>
          prev
            ? {
                ...prev,
                completedChapters: completed,
                chapterStatus: { ...prev.chapterStatus, [ch.id]: "done" },
              }
            : prev
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to rewrite chapter.";
        setBatchProgress((prev) =>
          prev
            ? {
                ...prev,
                active: false,
                errorMessage: msg,
                chapterStatus: { ...prev.chapterStatus, [ch.id]: "error" },
              }
            : prev
        );
        return;
      }
    }

    setBatchProgress((prev) => (prev ? { ...prev, active: false } : prev));
    setCanvasView("compare");
  }

  async function handleGenerateProse() {
    if (!chapter) return;
    setWriteError(null);
    setIsWriting(true);
    try {
      const res = await fetch("/api/book/write", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bookTitle: book.title,
          genre: book.genre,
          pov: book.pov,
          tense: book.tense,
          tone: book.tone,
          wordLevel: book.wordLevel,
          premise: book.premise,
          notes: book.notes,
          chapterTitle: chapter.title,
          chapterContent: chapter.content,
          instruction: writePrompt,
          length: writeLength,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to write prose.");
      setGeneratedDraft(data.text || "");
    } catch (err) {
      setWriteError(err instanceof Error ? err.message : "Could not generate text right now.");
    } finally {
      setIsWriting(false);
    }
  }

  function handleInsertDraft(mode: "append" | "cursor") {
    if (!chapter || !generatedDraft.trim()) return;
    pushUndo();
    const el = textareaRef.current;
    let nextContent = "";
    if (mode === "cursor" && el && el.selectionStart !== undefined) {
      const before = chapter.content.slice(0, el.selectionStart);
      const after = chapter.content.slice(el.selectionEnd);
      const lead = before.trim() && !before.endsWith("\n\n") ? "\n\n" : "";
      const trail = after.trim() && !after.startsWith("\n\n") ? "\n\n" : "";
      nextContent = `${before}${lead}${generatedDraft.trim()}${trail}${after}`;
    } else {
      nextContent = chapter.content.trim()
        ? `${chapter.content.trim()}\n\n${generatedDraft.trim()}`
        : generatedDraft.trim();
    }
    updateChapter(chapter.id, { content: nextContent });
    onSaveHistory({
      mode: `Book Write (${book.title})`,
      wordLevel: book.wordLevel,
      originalText: writePrompt || chapter.title,
      resultText: generatedDraft.trim(),
      summaryNote: `${chapter.title} · ${book.genre}`,
    });
    setGeneratedDraft("");
    setWritePrompt("");
  }

  async function handleRunEditor() {
    if (!chapter) return;
    const usingSelection = selectedText.length > 0;
    const targetText = usingSelection ? selectedText : chapter.content.trim();
    if (!targetText) {
      setEditError("Write or select text in the chapter before running the editor.");
      return;
    }

    const activeTone = editToneOverride === "book" ? book.tone : editToneOverride;
    const activeWordLevel =
      editWordLevelOverride === "book" ? book.wordLevel : editWordLevelOverride;

    setEditError(null);
    setEditResult(null);
    setAppliedSuggestions(new Set());
    setEditSourceText(targetText);
    setEditSourceIsSelection(usingSelection);
    setIsEditing(true);

    try {
      const res = await fetch("/api/book/edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: targetText,
          editType,
          tone: activeTone,
          wordLevel: activeWordLevel,
          genre: book.genre,
          pov: book.pov,
          tense: book.tense,
          notes: book.notes,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to edit passage.");
      setEditResult(data as BookEditResult);
      setEditSubTab("suggestions");
      onSaveHistory({
        mode: `Book ${editType}`,
        wordLevel: activeWordLevel,
        originalText: targetText,
        resultText: data.revisedText || "",
        summaryNote: data.editorialSummary,
      });
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Could not run the editor right now.");
    } finally {
      setIsEditing(false);
    }
  }

  function handleApplySuggestion(idx: number, original: string, suggested: string) {
    if (!chapter) return;
    const pos = chapter.content.indexOf(original);
    if (pos === -1) return;
    pushUndo();
    const updated =
      chapter.content.slice(0, pos) + suggested + chapter.content.slice(pos + original.length);
    updateChapter(chapter.id, { content: updated });
    setAppliedSuggestions((prev) => new Set(prev).add(idx));
  }

  function handleApplyFullRevision() {
    if (!chapter || !editResult?.revisedText) return;
    pushUndo();
    const backup = chapter.originalContent ?? chapter.content;
    if (editSourceIsSelection && editSourceText && chapter.content.includes(editSourceText)) {
      const pos = chapter.content.indexOf(editSourceText);
      const updated =
        chapter.content.slice(0, pos) +
        editResult.revisedText +
        chapter.content.slice(pos + editSourceText.length);
      updateChapter(chapter.id, { content: updated, originalContent: backup });
    } else {
      updateChapter(chapter.id, { content: editResult.revisedText, originalContent: backup });
    }
    setSelectedText("");
    setEditResult(null);
  }

  async function handleGenerateOutline() {
    if (!book.premise.trim()) {
      setOutlineError("Add a book premise first so the editor can plan chapters.");
      return;
    }
    setOutlineError(null);
    setIsOutlining(true);
    try {
      const res = await fetch("/api/book/outline", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: book.title,
          genre: book.genre,
          premise: book.premise,
          chapterCount: outlineCount,
          wordLevel: book.wordLevel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to generate outline.");
      updateBook((prev) => ({ ...prev, outline: (data.outline as BookOutlineItem[]) || [] }));
    } catch (err) {
      setOutlineError(err instanceof Error ? err.message : "Could not generate outline.");
    } finally {
      setIsOutlining(false);
    }
  }

  function handleExportManuscript(format: "md" | "txt") {
    const slug =
      book.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "manuscript";
    const header =
      format === "md"
        ? `# ${book.title}\n\n${book.author ? `*${book.author}*\n\n` : ""}---\n\n`
        : `${book.title.toUpperCase()}\n${book.author ? `${book.author}\n` : ""}\n`;
    const body = book.chapters
      .map((ch) =>
        format === "md"
          ? `## ${ch.title}\n\n${ch.content.trim()}`
          : `${ch.title}\n\n${ch.content.trim()}`
      )
      .join("\n\n\n");
    downloadTextFile(`${slug}.${format}`, `${header}${body}`);
  }

  const proseFontClass = useSerif ? "font-serif text-[16.5px]" : "font-sans text-[15px]";

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8">
      {/* Compact Header */}
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#14171a] sm:text-[26px] dark:text-[#eef1ef]">
            Book Studio
          </h1>
          <p className="mt-0.5 text-xs text-[#5a626a] dark:text-[#98a39d]">
            Import an already written book to humanize and clarify every chapter, or draft and line-edit from scratch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-[#5a626a] dark:text-[#98a39d]">
          <span className="font-mono tabular-nums">
            {totalBookWords.toLocaleString()} words · ~{estimatedPages}{" "}
            {estimatedPages === 1 ? "page" : "pages"}
            {humanizedChapterCount > 0 &&
              ` · ${humanizedChapterCount}/${book.chapters.length} humanized`}
          </span>
          <button
            type="button"
            onClick={() => setShowImportModal(true)}
            className="flex items-center gap-1.5 rounded-lg border border-[#146c43] bg-[#eaf4ee] px-3 py-1.5 font-semibold text-[#0f5334] transition-colors hover:bg-[#d8ebdf] dark:border-[#2e6b4a] dark:bg-[#182e22] dark:text-[#7ee2ad]"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import book</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportManuscript("md")}
            className="flex items-center gap-1 rounded-lg border border-[#dfe2e5] bg-white px-2.5 py-1.5 font-medium text-[#14171a] transition-colors hover:bg-[#f6f7f8] dark:border-[#2c3430] dark:bg-[#191f1c] dark:text-[#eef1ef] dark:hover:bg-[#232b27]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>.md</span>
          </button>
          <button
            type="button"
            onClick={() => handleExportManuscript("txt")}
            className="rounded-lg border border-[#dfe2e5] bg-white px-2.5 py-1.5 font-medium text-[#14171a] transition-colors hover:bg-[#f6f7f8] dark:border-[#2c3430] dark:bg-[#191f1c] dark:text-[#eef1ef] dark:hover:bg-[#232b27]"
          >
            .txt
          </button>
        </div>
      </div>

      {/* Main 3-Column Studio Shell */}
      <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-[#e0e3e6] bg-white shadow-[0_1px_3px_rgba(16,24,40,0.04)] lg:grid-cols-[248px_1fr_368px] dark:border-[#242c28] dark:bg-[#141917] dark:shadow-none">
        {/* Column 1: Books & Chapters Sidebar */}
        <aside className="flex flex-col border-b border-[#eceef0] bg-[#fafbfb] lg:border-b-0 lg:border-r dark:border-[#242c28] dark:bg-[#111614]">
          <div className="border-b border-[#eceef0] p-3.5 dark:border-[#222a26]">
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Select book project"
                value={book.id}
                onChange={(e) => handleSelectBook(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-[#d6dade] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#181e1b] dark:text-[#eef1ef]"
              >
                {books.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.title}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setShowNewBook((prev) => !prev);
                  setShowSettings(false);
                }}
                title="Create new book"
                aria-label="Create new book"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#d6dade] bg-white text-[#14171a] hover:bg-[#eaf4ee] hover:text-[#0f5334] dark:border-[#2d3631] dark:bg-[#181e1b] dark:text-[#eef1ef] dark:hover:bg-[#1c3226]"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowSettings((prev) => !prev);
                  setShowNewBook(false);
                }}
                title="Book settings"
                aria-label="Book settings"
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                  showSettings
                    ? "border-[#146c43] bg-[#eaf4ee] text-[#0f5334] dark:border-[#3e8e62] dark:bg-[#1c3226] dark:text-[#7ee2ad]"
                    : "border-[#d6dade] bg-white text-[#525866] hover:text-[#14171a] dark:border-[#2d3631] dark:bg-[#181e1b] dark:text-[#98a39d]"
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
              </button>
            </div>

            <p className="mt-2 truncate text-[11px] text-[#667079] dark:text-[#8c9891]">
              {book.genre} · {book.wordLevel} words
            </p>
          </div>

          {/* Inline New Book Form */}
          {showNewBook && (
            <form
              onSubmit={handleCreateBook}
              className="space-y-2 border-b border-[#eceef0] bg-white p-3.5 dark:border-[#222a26] dark:bg-[#161c19]"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#14171a] dark:text-[#eef1ef]">
                  New book
                </span>
                <button
                  type="button"
                  onClick={() => setShowNewBook(false)}
                  className="text-[#667079] hover:text-[#14171a] dark:text-[#8f9b94]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Book title"
                className="w-full rounded-lg border border-[#d6dade] bg-white px-2.5 py-1.5 text-xs text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#121714] dark:text-[#eef1ef]"
              />
              <select
                value={newGenre}
                onChange={(e) => setNewGenre(e.target.value)}
                className="w-full rounded-lg border border-[#d6dade] bg-white px-2 py-1.5 text-xs text-[#14171a] dark:border-[#2d3631] dark:bg-[#121714] dark:text-[#eef1ef]"
              >
                {BOOK_GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={newPov}
                  onChange={(e) => setNewPov(e.target.value as BookProject["pov"])}
                  className="rounded-lg border border-[#d6dade] bg-white px-1.5 py-1 text-[11px] text-[#14171a] dark:border-[#2d3631] dark:bg-[#121714] dark:text-[#eef1ef]"
                >
                  {POV_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <select
                  value={newTense}
                  onChange={(e) => setNewTense(e.target.value as BookProject["tense"])}
                  className="rounded-lg border border-[#d6dade] bg-white px-1.5 py-1 text-[11px] text-[#14171a] dark:border-[#2d3631] dark:bg-[#121714] dark:text-[#eef1ef]"
                >
                  {TENSE_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <select
                value={newWordLevel}
                onChange={(e) => setNewWordLevel(e.target.value as WordLevel)}
                className="w-full rounded-lg border border-[#d6dade] bg-white px-2 py-1.5 text-xs text-[#14171a] dark:border-[#2d3631] dark:bg-[#121714] dark:text-[#eef1ef]"
              >
                {WORD_LEVELS.map((w) => (
                  <option key={w.id} value={w.id}>
                    Word level: {w.label}
                  </option>
                ))}
              </select>
              <textarea
                rows={2}
                value={newPremise}
                onChange={(e) => setNewPremise(e.target.value)}
                placeholder="Brief premise or logline (optional)"
                className="w-full resize-none rounded-lg border border-[#d6dade] bg-white px-2.5 py-1.5 text-xs text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#121714] dark:text-[#eef1ef]"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-[#146c43] py-1.5 text-xs font-semibold text-white hover:bg-[#0f5334] dark:bg-[#2a8a59]"
              >
                Create manuscript
              </button>
            </form>
          )}

          {/* Inline Book Settings Drawer */}
          {showSettings && (
            <div className="space-y-2.5 border-b border-[#eceef0] bg-white p-3.5 text-xs dark:border-[#222a26] dark:bg-[#161c19]">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#14171a] dark:text-[#eef1ef]">Book details</span>
                <button
                  type="button"
                  onClick={() => setShowSettings(false)}
                  className="text-[#667079] hover:text-[#14171a] dark:text-[#8f9b94]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <input
                type="text"
                value={book.title}
                onChange={(e) => updateBook((prev) => ({ ...prev, title: e.target.value }))}
                aria-label="Book title"
                className="w-full rounded-lg border border-[#d6dade] bg-white px-2.5 py-1.5 text-xs text-[#14171a] dark:border-[#2d3631] dark:bg-[#121714] dark:text-[#eef1ef]"
              />
              <input
                type="text"
                value={book.author}
                onChange={(e) => updateBook((prev) => ({ ...prev, author: e.target.value }))}
                placeholder="Author name"
                className="w-full rounded-lg border border-[#d6dade] bg-white px-2.5 py-1.5 text-xs text-[#14171a] dark:border-[#2d3631] dark:bg-[#121714] dark:text-[#eef1ef]"
              />
              <select
                value={book.genre}
                onChange={(e) => updateBook((prev) => ({ ...prev, genre: e.target.value }))}
                className="w-full rounded-lg border border-[#d6dade] bg-white px-2 py-1.5 text-xs text-[#14171a] dark:border-[#2d3631] dark:bg-[#121714] dark:text-[#eef1ef]"
              >
                {BOOK_GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={book.pov}
                  onChange={(e) =>
                    updateBook((prev) => ({ ...prev, pov: e.target.value as BookProject["pov"] }))
                  }
                  className="rounded-lg border border-[#d6dade] bg-white px-1.5 py-1 text-[11px] text-[#14171a] dark:border-[#2d3631] dark:bg-[#121714] dark:text-[#eef1ef]"
                >
                  {POV_OPTIONS.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <select
                  value={book.tense}
                  onChange={(e) =>
                    updateBook((prev) => ({ ...prev, tense: e.target.value as BookProject["tense"] }))
                  }
                  className="rounded-lg border border-[#d6dade] bg-white px-1.5 py-1 text-[11px] text-[#14171a] dark:border-[#2d3631] dark:bg-[#121714] dark:text-[#eef1ef]"
                >
                  {TENSE_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={book.tone}
                  onChange={(e) =>
                    updateBook((prev) => ({ ...prev, tone: e.target.value as RewriteMode }))
                  }
                  className="rounded-lg border border-[#d6dade] bg-white px-1.5 py-1 text-[11px] text-[#14171a] dark:border-[#2d3631] dark:bg-[#121714] dark:text-[#eef1ef]"
                >
                  {REWRITE_MODES.filter((m) => m.id !== "Custom").map((m) => (
                    <option key={m.id} value={m.id}>
                      Tone: {m.label}
                    </option>
                  ))}
                </select>
                <select
                  value={book.wordLevel}
                  onChange={(e) =>
                    updateBook((prev) => ({ ...prev, wordLevel: e.target.value as WordLevel }))
                  }
                  className="rounded-lg border border-[#d6dade] bg-white px-1.5 py-1 text-[11px] text-[#14171a] dark:border-[#2d3631] dark:bg-[#121714] dark:text-[#eef1ef]"
                >
                  {WORD_LEVELS.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </div>
              {books.length > 1 && (
                <button
                  type="button"
                  onClick={handleDeleteBook}
                  className="w-full rounded-lg border border-[#f5c2c0] py-1 text-[11px] font-medium text-[#b42318] hover:bg-[#fef2f2] dark:border-[#5b2a27] dark:text-[#fda29b] dark:hover:bg-[#2a1716]"
                >
                  Delete this book
                </button>
              )}
            </div>
          )}

          {/* Chapter List */}
          <div className="flex-1 overflow-y-auto p-2.5">
            <div className="mb-1.5 flex items-center justify-between px-1.5">
              <span className="text-[11px] font-semibold text-[#5f6871] dark:text-[#8f9b94]">
                Chapters ({book.chapters.length})
              </span>
              <button
                type="button"
                onClick={() => handleAddChapter()}
                className="flex items-center gap-0.5 text-[11px] font-semibold text-[#146c43] hover:underline dark:text-[#42b579]"
              >
                <Plus className="h-3 w-3" />
                Add
              </button>
            </div>

            <div className="space-y-1">
              {book.chapters.map((ch, idx) => {
                const isActive = ch.id === chapter?.id;
                const chWords = getTextStats(ch.content).words;
                const bStatus = batchProgress?.chapterStatus[ch.id];
                return (
                  <div
                    key={ch.id}
                    className={`group flex items-center gap-1 rounded-lg px-2 py-2 transition-colors ${
                      isActive
                        ? "bg-[#eaf4ee] text-[#0f5334] dark:bg-[#1c3226] dark:text-[#7ee2ad]"
                        : "text-[#3c4248] hover:bg-[#f0f2f4] dark:text-[#c7d0cb] dark:hover:bg-[#1a211d]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setActiveChapterId(ch.id);
                        setEditResult(null);
                        setSelectedText("");
                        if (!ch.originalContent && (canvasView === "compare" || canvasView === "original" || canvasView === "diff")) {
                          setCanvasView("current");
                        }
                      }}
                      className="min-w-0 flex-1 text-left"
                    >
                      <p className="truncate text-xs font-medium">{ch.title || "Untitled"}</p>
                      <p className="font-mono text-[11px] opacity-75 tabular-nums">
                        {chWords} words
                        {bStatus === "working"
                          ? " · rewriting…"
                          : bStatus === "error"
                            ? " · failed"
                            : ch.humanizedAt
                              ? " · humanized"
                              : ""}
                      </p>
                    </button>

                    <div className="flex shrink-0 items-center opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() => handleMoveChapter(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Move chapter up"
                        className="rounded p-0.5 hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10"
                      >
                        <ArrowUp className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveChapter(idx, 1)}
                        disabled={idx === book.chapters.length - 1}
                        aria-label="Move chapter down"
                        className="rounded p-0.5 hover:bg-black/5 disabled:opacity-30 dark:hover:bg-white/10"
                      >
                        <ArrowDown className="h-3 w-3" />
                      </button>
                      {book.chapters.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteChapter(ch.id)}
                          aria-label="Delete chapter"
                          className="rounded p-0.5 hover:bg-[#fee4e2] hover:text-[#b42318] dark:hover:bg-[#3a1d1b]"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </aside>

        {/* Column 2: Manuscript Editor & Before/After Compare Canvas */}
        <section className="flex min-h-[620px] flex-col border-b border-[#eceef0] lg:border-b-0 lg:border-r dark:border-[#242c28]">
          {/* Chapter Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0f2f4] px-5 py-2.5 dark:border-[#202723]">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#667079] dark:text-[#8f9b94]">
              {chapter?.originalContent ? (
                <div className="flex items-center gap-0.5 rounded-lg bg-[#eff1f3] p-0.5 dark:bg-[#1a211d]">
                  {(
                    [
                      { id: "current", label: "Humanized" },
                      { id: "compare", label: "Compare" },
                      { id: "original", label: "Original" },
                      { id: "diff", label: "Diff" },
                    ] as const
                  ).map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setCanvasView(v.id)}
                      className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                        canvasView === v.id
                          ? "bg-white text-[#14171a] shadow-xs dark:bg-[#28322c] dark:text-[#eef1ef]"
                          : "text-[#5a626a] hover:text-[#14171a] dark:text-[#909c95]"
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              ) : (
                <>
                  <span className="font-mono tabular-nums">{chapterStats.words} words</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {formatReadingTime(chapterStats.readingSeconds)}
                  </span>
                </>
              )}

              {selectedText && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-medium text-[#146c43] dark:text-[#42b579]">
                    {getTextStats(selectedText).words} selected
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {chapter?.originalContent && (
                <button
                  type="button"
                  onClick={handleRevertToOriginal}
                  title="Restore the original unedited chapter text"
                  className="rounded-md px-2 py-1 text-xs font-medium text-[#525866] hover:bg-[#fef2f2] hover:text-[#b42318] dark:text-[#a2ada7] dark:hover:bg-[#2a1716] dark:hover:text-[#fda29b]"
                >
                  Revert
                </button>
              )}
              {undoSnapshot && (
                <button
                  type="button"
                  onClick={handleUndo}
                  className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#525866] hover:bg-[#f2f4f5] hover:text-[#14171a] dark:text-[#a2ada7] dark:hover:bg-[#202723]"
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  <span>Undo</span>
                </button>
              )}
              {selectedText && (
                <button
                  type="button"
                  onClick={() => onSendToParaphraser(selectedText, book.tone, book.wordLevel)}
                  className="rounded-md bg-[#eaf4ee] px-2.5 py-1 text-xs font-medium text-[#0f5334] hover:bg-[#d8ebdf] dark:bg-[#1c3226] dark:text-[#7ee2ad]"
                >
                  Paraphrase
                </button>
              )}
              <button
                type="button"
                onClick={() => setUseSerif((prev) => !prev)}
                className="rounded-md px-2 py-1 text-xs font-medium text-[#525866] hover:bg-[#f2f4f5] dark:text-[#a2ada7] dark:hover:bg-[#202723]"
              >
                {useSerif ? "Serif" : "Sans"}
              </button>
            </div>
          </div>

          {/* Chapter Canvas Body */}
          {chapter && (
            <div className="flex flex-1 flex-col px-6 py-5 sm:px-8">
              <input
                type="text"
                value={chapter.title}
                onChange={(e) => updateChapter(chapter.id, { title: e.target.value })}
                placeholder="Chapter title"
                className="font-display w-full bg-transparent text-2xl font-semibold tracking-tight text-[#14171a] placeholder:text-[#98a1aa] focus:outline-none dark:text-[#eef1ef] dark:placeholder:text-[#55605b]"
              />
              <div className="mt-1 flex flex-wrap items-center gap-3 border-b border-[#eceef0] pb-2.5 text-xs text-[#667079] dark:border-[#222a26] dark:text-[#8f9b94]">
                <input
                  type="text"
                  value={chapter.summary}
                  onChange={(e) => updateChapter(chapter.id, { summary: e.target.value })}
                  placeholder="Optional chapter goal or summary…"
                  className="min-w-0 flex-1 bg-transparent text-xs text-[#5f6871] placeholder:text-[#98a1aa] focus:outline-none dark:text-[#98a39d]"
                />
                {chapter.originalContent && (
                  <span className="shrink-0 font-mono text-[11px] tabular-nums">
                    {originalStats.words} → {chapterStats.words} w · {humanizedChangePct}% rewritten
                  </span>
                )}
              </div>

              {canvasView === "compare" && chapter.originalContent ? (
                <div className="mt-4 grid flex-1 grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="flex flex-col rounded-xl border border-[#eceef0] bg-[#fafbfb] p-4 dark:border-[#242c28] dark:bg-[#101512]">
                    <p className="mb-2 text-[11px] font-semibold text-[#667079] dark:text-[#8f9b94]">
                      Original draft ({originalStats.words} words)
                    </p>
                    <p
                      className={`flex-1 whitespace-pre-wrap leading-[1.8] text-[#4f565e] dark:text-[#a2ada7] ${proseFontClass}`}
                    >
                      {chapter.originalContent}
                    </p>
                  </div>
                  <div className="flex flex-col rounded-xl border border-[#cfe3d7] bg-white p-4 dark:border-[#244132] dark:bg-[#141a17]">
                    <p className="mb-2 text-[11px] font-semibold text-[#0f5334] dark:text-[#7ee2ad]">
                      Humanized version ({chapterStats.words} words · editable)
                    </p>
                    <textarea
                      ref={textareaRef}
                      value={chapter.content}
                      onChange={(e) => updateChapter(chapter.id, { content: e.target.value })}
                      onSelect={captureSelection}
                      onKeyUp={captureSelection}
                      onMouseUp={captureSelection}
                      spellCheck
                      className={`min-h-[380px] w-full flex-1 resize-none bg-transparent leading-[1.8] text-[#14171a] focus:outline-none dark:text-[#eef1ef] ${proseFontClass}`}
                    />
                  </div>
                </div>
              ) : canvasView === "original" && chapter.originalContent ? (
                <div
                  className={`mt-5 flex-1 whitespace-pre-wrap leading-[1.85] text-[#444c54] dark:text-[#b4c0b9] ${proseFontClass}`}
                >
                  {chapter.originalContent}
                </div>
              ) : canvasView === "diff" && chapter.originalContent ? (
                <div
                  className={`mt-5 flex-1 whitespace-pre-wrap leading-[1.85] ${proseFontClass}`}
                >
                  {chapterDiffTokens.map((tok, i) =>
                    tok.type === "removed" ? (
                      <del
                        key={i}
                        className="rounded-sm bg-[#fee4e2] px-0.5 text-[#912018] line-through dark:bg-[#3a1d1b] dark:text-[#fda29b]"
                      >
                        {tok.value}
                      </del>
                    ) : tok.type === "added" ? (
                      <ins
                        key={i}
                        className="rounded-sm bg-[#dcf2e6] px-0.5 text-[#0f5334] no-underline dark:bg-[#193326] dark:text-[#7ee2ad]"
                      >
                        {tok.value}
                      </ins>
                    ) : (
                      <span key={i} className="text-[#4a525a] dark:text-[#b4c0b9]">
                        {tok.value}
                      </span>
                    )
                  )}
                </div>
              ) : (
                <textarea
                  ref={textareaRef}
                  value={chapter.content}
                  onChange={(e) => updateChapter(chapter.id, { content: e.target.value })}
                  onSelect={captureSelection}
                  onKeyUp={captureSelection}
                  onMouseUp={captureSelection}
                  placeholder="Paste an existing chapter here, import a full book above, or draft new scenes from the right panel…"
                  spellCheck
                  className={`mt-5 min-h-[420px] w-full flex-1 resize-none bg-transparent leading-[1.85] text-[#1a1f24] placeholder:text-[#9ca4ac] focus:outline-none dark:text-[#e6ece8] dark:placeholder:text-[#5d6862] ${proseFontClass}`}
                />
              )}
            </div>
          )}
        </section>

        {/* Column 3: Humanize / Write / Edit / Outline / Notes Panel */}
        <aside className="flex flex-col bg-[#fafbfb] dark:bg-[#111614]">
          <div className="flex border-b border-[#eceef0] px-1 pt-2 dark:border-[#242c28]">
            {(
              [
                { id: "humanize", label: "Humanize" },
                { id: "write", label: "Write" },
                { id: "edit", label: "Edit" },
                { id: "outline", label: "Outline" },
                { id: "notes", label: "Notes" },
              ] as const
            ).map((tab) => {
              const active = assistantTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setAssistantTab(tab.id)}
                  className={`relative flex-1 whitespace-nowrap px-1 py-2 text-[11.5px] font-semibold transition-colors ${
                    active
                      ? "text-[#14171a] dark:text-[#eef1ef]"
                      : "text-[#667079] hover:text-[#14171a] dark:text-[#8e9a93] dark:hover:text-[#eef1ef]"
                  }`}
                >
                  {tab.label}
                  {active && (
                    <span className="absolute inset-x-1.5 bottom-0 h-[2px] bg-[#146c43] dark:bg-[#42b579]" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {/* HUMANIZE TAB */}
            {assistantTab === "humanize" && (
              <div className="space-y-4">
                <p className="text-xs leading-relaxed text-[#5a626a] dark:text-[#98a39d]">
                  Rewrite an existing chapter—or your entire imported book—so it sounds authentically human, reads effortlessly, and keeps every fact intact.
                </p>

                <div>
                  <label
                    htmlFor="humanize-goal"
                    className="mb-1 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]"
                  >
                    Rewriting goal
                  </label>
                  <select
                    id="humanize-goal"
                    value={humanizeGoal}
                    onChange={(e) => setHumanizeGoal(e.target.value as HumanizeGoal)}
                    className="w-full rounded-lg border border-[#d6dade] bg-white px-2.5 py-1.5 text-xs text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#171d1a] dark:text-[#eef1ef]"
                  >
                    {HUMANIZE_GOALS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label} — {g.hint}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]">
                    Rewrite depth
                  </span>
                  <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#eff1f3] p-0.5 dark:bg-[#1a211d]">
                    {HUMANIZE_STRENGTHS.map((str) => (
                      <button
                        key={str}
                        type="button"
                        onClick={() => setHumanizeStrength(str)}
                        className={`rounded-md py-1.5 text-[11px] font-medium transition-colors ${
                          humanizeStrength === str
                            ? "bg-white text-[#14171a] shadow-xs dark:bg-[#28322c] dark:text-[#eef1ef]"
                            : "text-[#5a626a] hover:text-[#14171a] dark:text-[#909c95]"
                        }`}
                      >
                        {str}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="humanize-tone"
                      className="mb-1 block text-[11px] font-medium text-[#5f6871] dark:text-[#8f9b94]"
                    >
                      Voice / tone
                    </label>
                    <select
                      id="humanize-tone"
                      value={humanizeTone}
                      onChange={(e) => setHumanizeTone(e.target.value as RewriteMode)}
                      className="w-full rounded-lg border border-[#d6dade] bg-white px-2 py-1.5 text-xs text-[#14171a] dark:border-[#2d3631] dark:bg-[#171d1a] dark:text-[#eef1ef]"
                    >
                      {REWRITE_MODES.filter((m) => m.id !== "Custom").map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="humanize-word-level"
                      className="mb-1 block text-[11px] font-medium text-[#5f6871] dark:text-[#8f9b94]"
                    >
                      Word level
                    </label>
                    <select
                      id="humanize-word-level"
                      value={humanizeWordLevel}
                      onChange={(e) => setHumanizeWordLevel(e.target.value as WordLevel | "book")}
                      className="w-full rounded-lg border border-[#d6dade] bg-white px-2 py-1.5 text-xs text-[#14171a] dark:border-[#2d3631] dark:bg-[#171d1a] dark:text-[#eef1ef]"
                    >
                      <option value="book">Book ({book.wordLevel})</option>
                      {WORD_LEVELS.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="voice-note"
                    className="mb-1 block text-[11px] font-medium text-[#5f6871] dark:text-[#8f9b94]"
                  >
                    Custom voice instruction (optional)
                  </label>
                  <input
                    id="voice-note"
                    type="text"
                    value={voiceNote}
                    onChange={(e) => setVoiceNote(e.target.value)}
                    placeholder="e.g. warm mentor tone, crisp journalism, UK spelling"
                    className="w-full rounded-lg border border-[#d6dade] bg-white px-2.5 py-1.5 text-xs text-[#14171a] placeholder:text-[#8d969f] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#171d1a] dark:text-[#eef1ef]"
                  />
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-xs text-[#495057] dark:text-[#b2bdb7]">
                  <input
                    type="checkbox"
                    checked={preserveFacts}
                    onChange={(e) => setPreserveFacts(e.target.checked)}
                    className="h-3.5 w-3.5 rounded accent-[#146c43]"
                  />
                  <span>Keep every exact name, quote &amp; fact</span>
                </label>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => void handleHumanizeChapter()}
                    disabled={isHumanizing || Boolean(batchProgress?.active) || !chapter?.content.trim()}
                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#146c43] py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0f5334] disabled:opacity-50 dark:bg-[#2a8a59] dark:hover:bg-[#339f68]"
                  >
                    {isHumanizing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        <span>{chunkStatusText || "Humanizing chapter…"}</span>
                      </>
                    ) : (
                      <span>
                        {selectedText
                          ? `Humanize selection (${getTextStats(selectedText).words}w)`
                          : "Humanize current chapter"}
                      </span>
                    )}
                  </button>

                  {batchProgress?.active ? (
                    <button
                      type="button"
                      onClick={() => {
                        stopBatchRef.current = true;
                      }}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#d6dade] bg-white py-2 text-xs font-medium text-[#b42318] hover:bg-[#fef2f2] dark:border-[#5b2a27] dark:bg-[#191f1c] dark:text-[#fda29b]"
                    >
                      <Square className="h-3 w-3 fill-current" />
                      <span>Stop book rewrite</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleHumanizeEntireBook()}
                      disabled={isHumanizing || totalBookWords === 0}
                      className="w-full rounded-lg border border-[#146c43] bg-white py-2 text-xs font-semibold text-[#0f5334] transition-colors hover:bg-[#eaf4ee] disabled:opacity-50 dark:border-[#2e6b4a] dark:bg-[#171d1a] dark:text-[#7ee2ad] dark:hover:bg-[#1c3226]"
                    >
                      Humanize entire book ({book.chapters.filter((c) => c.content.trim()).length}{" "}
                      {book.chapters.filter((c) => c.content.trim()).length === 1
                        ? "chapter"
                        : "chapters"}
                      )
                    </button>
                  )}
                </div>

                {/* Live Batch Progress */}
                {batchProgress && (
                  <div className="rounded-xl border border-[#dfe2e5] bg-white p-3 dark:border-[#2a332e] dark:bg-[#161c19]">
                    <div className="mb-1.5 flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-[#14171a] dark:text-[#eef1ef]">
                        {batchProgress.active
                          ? `Rewriting: ${batchProgress.currentChapterTitle}`
                          : batchProgress.errorMessage
                            ? "Stopped with error"
                            : "Entire book humanized"}
                      </span>
                      <span className="font-mono tabular-nums text-[#667079] dark:text-[#8f9b94]">
                        {batchProgress.completedChapters}/{batchProgress.totalChapters}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e8ebee] dark:bg-[#222a26]">
                      <div
                        className="h-full bg-[#146c43] transition-all duration-300 dark:bg-[#42b579]"
                        style={{
                          width: `${
                            batchProgress.totalChapters > 0
                              ? (batchProgress.completedChapters / batchProgress.totalChapters) * 100
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                    {batchProgress.errorMessage && (
                      <p className="mt-2 text-[11px] text-[#b42318] dark:text-[#fda29b]">
                        {batchProgress.errorMessage}
                      </p>
                    )}
                  </div>
                )}

                {humanizeError && (
                  <p className="rounded-lg border border-[#f5c2c0] bg-[#fef3f2] px-3 py-2 text-xs text-[#b42318] dark:border-[#5b2a27] dark:bg-[#2a1716] dark:text-[#fda29b]">
                    {humanizeError}
                  </p>
                )}

                {/* What was improved in this chapter */}
                {chapter?.lastImprovements && chapter.lastImprovements.length > 0 && (
                  <div className="rounded-xl border border-[#dfe2e5] bg-white p-3.5 dark:border-[#2a332e] dark:bg-[#161c19]">
                    <p className="text-[11px] font-semibold text-[#0f5334] dark:text-[#7ee2ad]">
                      What improved in this chapter
                    </p>
                    {chapter.lastReadabilityNote && (
                      <p className="mt-1 text-xs leading-relaxed text-[#252b31] dark:text-[#d8e0db]">
                        {chapter.lastReadabilityNote}
                      </p>
                    )}
                    <ul className="mt-2 space-y-1 border-t border-[#f0f2f4] pt-2 text-[11.5px] leading-relaxed text-[#525866] dark:border-[#242c28] dark:text-[#a2ada7]">
                      {chapter.lastImprovements.map((item, idx) => (
                        <li key={idx}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* WRITE TAB */}
            {assistantTab === "write" && (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="book-word-level"
                    className="mb-1 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]"
                  >
                    Vocabulary level
                  </label>
                  <select
                    id="book-word-level"
                    value={book.wordLevel}
                    onChange={(e) =>
                      updateBook((prev) => ({ ...prev, wordLevel: e.target.value as WordLevel }))
                    }
                    className="w-full rounded-lg border border-[#d6dade] bg-white px-2.5 py-1.5 text-xs text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#171d1a] dark:text-[#eef1ef]"
                  >
                    {WORD_LEVELS.map((lvl) => (
                      <option key={lvl.id} value={lvl.id}>
                        {lvl.label} — {lvl.hint}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="write-direction"
                    className="mb-1 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]"
                  >
                    What happens next?
                  </label>
                  <textarea
                    id="write-direction"
                    rows={4}
                    value={writePrompt}
                    onChange={(e) => setWritePrompt(e.target.value)}
                    placeholder="e.g. Ines hurries down the rain-soaked lane to Senhor Duarte's clock shop and watches his face pale when he sees the compass dial."
                    className="w-full resize-none rounded-lg border border-[#d6dade] bg-white px-3 py-2 text-xs leading-relaxed text-[#14171a] placeholder:text-[#8d969f] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#171d1a] dark:text-[#eef1ef]"
                  />
                </div>

                <div>
                  <span className="mb-1.5 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]">
                    Draft length
                  </span>
                  <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#eff1f3] p-0.5 dark:bg-[#1a211d]">
                    {(
                      [
                        { id: "short", label: "Paragraph" },
                        { id: "medium", label: "Scene" },
                        { id: "chapter", label: "Long draft" },
                      ] as const
                    ).map((len) => (
                      <button
                        key={len.id}
                        type="button"
                        onClick={() => setWriteLength(len.id)}
                        className={`rounded-md py-1.5 text-[11px] font-medium transition-colors ${
                          writeLength === len.id
                            ? "bg-white text-[#14171a] shadow-xs dark:bg-[#28322c] dark:text-[#eef1ef]"
                            : "text-[#5a626a] hover:text-[#14171a] dark:text-[#909c95]"
                        }`}
                      >
                        {len.label}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleGenerateProse()}
                  disabled={isWriting}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#146c43] py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0f5334] disabled:opacity-50 dark:bg-[#2a8a59] dark:hover:bg-[#339f68]"
                >
                  {isWriting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Drafting prose…</span>
                    </>
                  ) : (
                    <span>{chapter?.content.trim() ? "Continue writing" : "Write opening"}</span>
                  )}
                </button>

                {writeError && (
                  <p className="rounded-lg border border-[#f5c2c0] bg-[#fef3f2] px-3 py-2 text-xs text-[#b42318] dark:border-[#5b2a27] dark:bg-[#2a1716] dark:text-[#fda29b]">
                    {writeError}
                  </p>
                )}

                {generatedDraft && (
                  <div className="rounded-xl border border-[#dfe2e5] bg-white p-3.5 dark:border-[#2a332e] dark:bg-[#161c19]">
                    <div className="mb-2 flex items-center justify-between text-[11px] text-[#667079] dark:text-[#8f9b94]">
                      <span className="font-semibold text-[#14171a] dark:text-[#eef1ef]">
                        Draft preview
                      </span>
                      <span className="font-mono tabular-nums">
                        {getTextStats(generatedDraft).words} words
                      </span>
                    </div>
                    <p className="max-h-60 overflow-y-auto whitespace-pre-wrap font-serif text-[13.5px] leading-relaxed text-[#1f2428] dark:text-[#dde4e0]">
                      {generatedDraft}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleInsertDraft("append")}
                        className="flex-1 rounded-lg bg-[#146c43] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0f5334] dark:bg-[#2a8a59]"
                      >
                        Append
                      </button>
                      <button
                        type="button"
                        onClick={() => handleInsertDraft("cursor")}
                        className="rounded-lg border border-[#d6dade] bg-white px-2.5 py-1.5 text-xs font-medium text-[#14171a] hover:bg-[#f3f4f6] dark:border-[#2d3631] dark:bg-[#1b221e] dark:text-[#eef1ef]"
                      >
                        At cursor
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(generatedDraft);
                          setCopiedDraft(true);
                          window.setTimeout(() => setCopiedDraft(false), 1500);
                        }}
                        aria-label="Copy draft"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#d6dade] bg-white text-[#525866] hover:bg-[#f3f4f6] dark:border-[#2d3631] dark:bg-[#1b221e] dark:text-[#c7d0cb]"
                      >
                        {copiedDraft ? (
                          <Check className="h-3.5 w-3.5 text-[#146c43]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleGenerateProse()}
                        aria-label="Regenerate draft"
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#d6dade] bg-white text-[#525866] hover:bg-[#f3f4f6] dark:border-[#2d3631] dark:bg-[#1b221e] dark:text-[#c7d0cb]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* EDIT TAB */}
            {assistantTab === "edit" && (
              <div className="space-y-3.5">
                <div>
                  <label
                    htmlFor="edit-type-select"
                    className="mb-1 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]"
                  >
                    Editorial pass
                  </label>
                  <select
                    id="edit-type-select"
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as BookEditType)}
                    className="w-full rounded-lg border border-[#d6dade] bg-white px-2.5 py-1.5 text-xs text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#171d1a] dark:text-[#eef1ef]"
                  >
                    {EDIT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="edit-tone"
                      className="mb-1 block text-[11px] font-medium text-[#5f6871] dark:text-[#8f9b94]"
                    >
                      Tone
                    </label>
                    <select
                      id="edit-tone"
                      value={editToneOverride}
                      onChange={(e) =>
                        setEditToneOverride(e.target.value as RewriteMode | "book")
                      }
                      className="w-full rounded-lg border border-[#d6dade] bg-white px-2 py-1.5 text-xs text-[#14171a] dark:border-[#2d3631] dark:bg-[#171d1a] dark:text-[#eef1ef]"
                    >
                      <option value="book">Book ({book.tone})</option>
                      {REWRITE_MODES.filter((m) => m.id !== "Custom").map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="edit-word-level"
                      className="mb-1 block text-[11px] font-medium text-[#5f6871] dark:text-[#8f9b94]"
                    >
                      Word level
                    </label>
                    <select
                      id="edit-word-level"
                      value={editWordLevelOverride}
                      onChange={(e) =>
                        setEditWordLevelOverride(e.target.value as WordLevel | "book")
                      }
                      className="w-full rounded-lg border border-[#d6dade] bg-white px-2 py-1.5 text-xs text-[#14171a] dark:border-[#2d3631] dark:bg-[#171d1a] dark:text-[#eef1ef]"
                    >
                      <option value="book">Book ({book.wordLevel})</option>
                      {WORD_LEVELS.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void handleRunEditor()}
                  disabled={isEditing || !chapter?.content.trim()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#146c43] py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0f5334] disabled:opacity-50 dark:bg-[#2a8a59] dark:hover:bg-[#339f68]"
                >
                  {isEditing ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Reviewing manuscript…</span>
                    </>
                  ) : (
                    <span>
                      {selectedText
                        ? `Edit selection (${getTextStats(selectedText).words}w)`
                        : `Run ${editType}`}
                    </span>
                  )}
                </button>

                {editError && (
                  <p className="rounded-lg border border-[#f5c2c0] bg-[#fef3f2] px-3 py-2 text-xs text-[#b42318] dark:border-[#5b2a27] dark:bg-[#2a1716] dark:text-[#fda29b]">
                    {editError}
                  </p>
                )}

                {editResult && (
                  <div className="space-y-3 pt-1">
                    <div className="rounded-xl border border-[#e0e3e6] bg-white p-3 dark:border-[#28312c] dark:bg-[#161c19]">
                      <p className="text-xs leading-relaxed text-[#252b31] dark:text-[#d8e0db]">
                        {editResult.editorialSummary}
                      </p>
                      {editResult.strengths?.length > 0 && (
                        <div className="mt-2 border-t border-[#f0f2f4] pt-2 dark:border-[#242c28]">
                          <p className="mb-1 text-[11px] font-semibold text-[#0f5334] dark:text-[#7ee2ad]">
                            What works well
                          </p>
                          <ul className="space-y-1 text-[11px] text-[#525866] dark:text-[#9ea9a3]">
                            {editResult.strengths.map((s, idx) => (
                              <li key={idx}>• {s}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={handleApplyFullRevision}
                        className="mt-3 w-full rounded-lg border border-[#146c43] bg-[#eaf4ee] py-1.5 text-xs font-semibold text-[#0f5334] hover:bg-[#d8ebdf] dark:border-[#2e6b4a] dark:bg-[#1a3024] dark:text-[#7ee2ad]"
                      >
                        {editSourceIsSelection ? "Replace selected text" : "Apply full revision"}
                      </button>
                    </div>

                    <div className="flex gap-1 rounded-lg bg-[#eff1f3] p-0.5 dark:bg-[#1a211d]">
                      <button
                        type="button"
                        onClick={() => setEditSubTab("suggestions")}
                        className={`flex-1 rounded-md py-1 text-[11px] font-medium ${
                          editSubTab === "suggestions"
                            ? "bg-white text-[#14171a] shadow-xs dark:bg-[#28322c] dark:text-[#eef1ef]"
                            : "text-[#5a626a] dark:text-[#909c95]"
                        }`}
                      >
                        Line notes ({editResult.suggestions.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditSubTab("diff")}
                        className={`flex-1 rounded-md py-1 text-[11px] font-medium ${
                          editSubTab === "diff"
                            ? "bg-white text-[#14171a] shadow-xs dark:bg-[#28322c] dark:text-[#eef1ef]"
                            : "text-[#5a626a] dark:text-[#909c95]"
                        }`}
                      >
                        Inline diff
                      </button>
                    </div>

                    {editSubTab === "suggestions" ? (
                      <div className="space-y-2">
                        {editResult.suggestions.map((sug, idx) => {
                          const applied = appliedSuggestions.has(idx);
                          const canApply = !applied && chapter?.content.includes(sug.original);
                          return (
                            <div
                              key={idx}
                              className="rounded-xl border border-[#e3e6e9] bg-white p-3 text-xs dark:border-[#28312c] dark:bg-[#161c19]"
                            >
                              <div className="mb-1.5 flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-[#5f6871] dark:text-[#94a099]">
                                  {sug.category}
                                </span>
                                {applied ? (
                                  <span className="text-[11px] font-medium text-[#146c43] dark:text-[#42b579]">
                                    Applied
                                  </span>
                                ) : (
                                  canApply && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleApplySuggestion(idx, sug.original, sug.suggested)
                                      }
                                      className="font-semibold text-[#146c43] hover:underline dark:text-[#42b579]"
                                    >
                                      Apply
                                    </button>
                                  )
                                )}
                              </div>
                              <p className="rounded bg-[#fef2f2] px-2 py-1 text-[11.5px] leading-relaxed text-[#912018] line-through dark:bg-[#331a18] dark:text-[#fda29b]">
                                {sug.original}
                              </p>
                              <p className="mt-1 rounded bg-[#eaf4ee] px-2 py-1 text-[11.5px] leading-relaxed text-[#0f5334] dark:bg-[#182e22] dark:text-[#7ee2ad]">
                                {sug.suggested}
                              </p>
                              <p className="mt-1.5 text-[11px] text-[#5a626a] dark:text-[#939f98]">
                                {sug.reason}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="max-h-72 overflow-y-auto rounded-xl border border-[#e3e6e9] bg-white p-3 font-serif text-[13px] leading-relaxed whitespace-pre-wrap dark:border-[#28312c] dark:bg-[#161c19]">
                        {editorDiffTokens.map((tok, i) =>
                          tok.type === "removed" ? (
                            <del
                              key={i}
                              className="bg-[#fee4e2] text-[#912018] line-through dark:bg-[#3a1d1b] dark:text-[#fda29b]"
                            >
                              {tok.value}
                            </del>
                          ) : tok.type === "added" ? (
                            <ins
                              key={i}
                              className="bg-[#dcf2e6] text-[#0f5334] no-underline dark:bg-[#193326] dark:text-[#7ee2ad]"
                            >
                              {tok.value}
                            </ins>
                          ) : (
                            <span key={i} className="text-[#454d55] dark:text-[#b4c0b9]">
                              {tok.value}
                            </span>
                          )
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* OUTLINE TAB */}
            {assistantTab === "outline" && (
              <div className="space-y-3.5">
                <div>
                  <label
                    htmlFor="book-premise"
                    className="mb-1 block text-xs font-medium text-[#495057] dark:text-[#b2bdb7]"
                  >
                    Premise / logline
                  </label>
                  <textarea
                    id="book-premise"
                    rows={4}
                    value={book.premise}
                    onChange={(e) => updateBook((prev) => ({ ...prev, premise: e.target.value }))}
                    placeholder="Summarize your book's central conflict, arc, or core thesis…"
                    className="w-full resize-none rounded-lg border border-[#d6dade] bg-white px-3 py-2 text-xs leading-relaxed text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#171d1a] dark:text-[#eef1ef]"
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="outline-count"
                    className="text-xs font-medium text-[#5a626a] dark:text-[#98a39d]"
                  >
                    Chapters
                  </label>
                  <select
                    id="outline-count"
                    value={outlineCount}
                    onChange={(e) => setOutlineCount(Number(e.target.value))}
                    className="rounded-lg border border-[#d6dade] bg-white px-2.5 py-1 text-xs text-[#14171a] dark:border-[#2d3631] dark:bg-[#171d1a] dark:text-[#eef1ef]"
                  >
                    {[5, 8, 10, 12, 16].map((n) => (
                      <option key={n} value={n}>
                        {n} chapters
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={() => void handleGenerateOutline()}
                  disabled={isOutlining || !book.premise.trim()}
                  className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#146c43] py-2 text-xs font-semibold text-white hover:bg-[#0f5334] disabled:opacity-50 dark:bg-[#2a8a59]"
                >
                  {isOutlining ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Planning outline…</span>
                    </>
                  ) : (
                    <span>
                      {book.outline.length > 0 ? "Regenerate outline" : "Generate outline"}
                    </span>
                  )}
                </button>

                {outlineError && (
                  <p className="rounded-lg border border-[#f5c2c0] bg-[#fef3f2] px-3 py-2 text-xs text-[#b42318] dark:border-[#5b2a27] dark:bg-[#2a1716] dark:text-[#fda29b]">
                    {outlineError}
                  </p>
                )}

                {book.outline.length > 0 && (
                  <div className="space-y-2.5 pt-1">
                    {book.outline.map((item) => (
                      <div
                        key={item.chapterNumber}
                        className="rounded-xl border border-[#e3e6e9] bg-white p-3 dark:border-[#28312c] dark:bg-[#161c19]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-xs font-semibold text-[#14171a] dark:text-[#eef1ef]">
                            {item.chapterNumber}. {item.title}
                          </h3>
                          <button
                            type="button"
                            onClick={() =>
                              handleAddChapter({
                                title: `Chapter ${item.chapterNumber}: ${item.title}`,
                                summary: item.goal,
                              })
                            }
                            className="shrink-0 text-[11px] font-semibold text-[#146c43] hover:underline dark:text-[#42b579]"
                          >
                            + Draft
                          </button>
                        </div>
                        <p className="mt-1 text-[11.5px] leading-relaxed text-[#525866] dark:text-[#a2ada7]">
                          {item.goal}
                        </p>
                        {item.beats?.length > 0 && (
                          <ul className="mt-2 space-y-1 border-t border-[#f0f2f4] pt-2 text-[11px] text-[#5f6871] dark:border-[#222a26] dark:text-[#8f9b94]">
                            {item.beats.map((beat, bIdx) => (
                              <li key={bIdx}>• {beat}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* NOTES TAB */}
            {assistantTab === "notes" && (
              <div className="flex h-full flex-col gap-2">
                <p className="text-xs leading-relaxed text-[#5a626a] dark:text-[#98a39d]">
                  Track characters, settings, rules, and facts. These notes automatically guide both drafting and editing.
                </p>
                <textarea
                  value={book.notes}
                  onChange={(e) => updateBook((prev) => ({ ...prev, notes: e.target.value }))}
                  rows={18}
                  placeholder="Characters, worldbuilding details, research citations, style reminders…"
                  className="min-h-[360px] w-full flex-1 resize-none rounded-xl border border-[#d6dade] bg-white px-3 py-2.5 text-xs leading-relaxed text-[#14171a] placeholder:text-[#8d969f] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#171d1a] dark:text-[#eef1ef]"
                />
              </div>
            )}
          </div>
        </aside>
      </div>

      {showImportModal && (
        <ImportBookModal
          onClose={() => setShowImportModal(false)}
          onImportAsNewBook={handleImportAsNewBook}
        />
      )}
    </div>
  );
}
