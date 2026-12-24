import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Check,
  ClipboardPaste,
  Copy,
  Download,
  FileText,
  Loader2,
  Moon,
  RotateCcw,
  Sun,
  Trash2,
  Upload,
} from "lucide-react";
import {
  REWRITE_MODES,
  SAMPLE_PASSAGES,
  SYNONYM_LEVEL_LABELS,
  WORD_LEVELS,
  type ParaphraseResult,
  type RewriteMode,
  type SentenceBreakdown,
  type SynonymLevel,
  type WordLevel,
} from "../types";
import {
  computeChangePercent,
  computeWordDiff,
  downloadTextFile,
  formatReadingTime,
  getTextStats,
  normalizeWordKey,
  preserveCasing,
} from "../utils/text";
import { FreezeWordsPopover } from "./FreezeWordsPopover";
import { SynonymPopover } from "./SynonymPopover";

type OutputViewTab = "interactive" | "diff" | "edit";

interface ParaphraseWorkbenchProps {
  inputText: string;
  setInputText: (text: string) => void;
  outputText: string;
  setOutputText: (text: string) => void;
  mode: RewriteMode;
  setMode: (mode: RewriteMode) => void;
  customTone: string;
  setCustomTone: (tone: string) => void;
  wordLevel: WordLevel;
  setWordLevel: (level: WordLevel) => void;
  synonymLevel: SynonymLevel;
  setSynonymLevel: (level: SynonymLevel) => void;
  frozenWords: string[];
  setFrozenWords: (words: string[]) => void;
  result: ParaphraseResult | null;
  setResult: (result: ParaphraseResult | null) => void;
  onSaveHistory: (entry: {
    mode: string;
    wordLevel?: WordLevel;
    customTone?: string;
    synonymLevel: SynonymLevel;
    originalText: string;
    resultText: string;
    summaryNote?: string;
  }) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
}

interface ActiveSynonymMenu {
  word: string;
  rawTokenIndex: number;
  paragraphIndex: number;
  sentence: string;
  rect: DOMRect;
  alternatives: string[];
  partOfSpeech?: string;
  isLoading: boolean;
  error?: string;
}

export function ParaphraseWorkbench({
  inputText,
  setInputText,
  outputText,
  setOutputText,
  mode,
  setMode,
  customTone,
  setCustomTone,
  wordLevel,
  setWordLevel,
  synonymLevel,
  setSynonymLevel,
  frozenWords,
  setFrozenWords,
  result,
  setResult,
  onSaveHistory,
  theme,
  onToggleTheme,
}: ParaphraseWorkbenchProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [sampleIndex, setSampleIndex] = useState(0);
  const [outputTab, setOutputTab] = useState<OutputViewTab>("interactive");
  const [highlightChanges, setHighlightChanges] = useState(true);
  const [useSerif, setUseSerif] = useState(false);
  const [synonymMenu, setSynonymMenu] = useState<ActiveSynonymMenu | null>(null);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const inputStats = useMemo(() => getTextStats(inputText), [inputText]);
  const outputStats = useMemo(() => getTextStats(outputText), [outputText]);
  const changePercent = useMemo(
    () => (inputText && outputText ? computeChangePercent(inputText, outputText) : 0),
    [inputText, outputText]
  );

  const originalWordSet = useMemo(() => {
    const words = inputText.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
    return new Set(words);
  }, [inputText]);

  const synonymLookup = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!result?.synonyms) return map;
    for (const entry of result.synonyms) {
      const key = normalizeWordKey(entry.word);
      if (key && Array.isArray(entry.alternatives) && entry.alternatives.length > 0) {
        map.set(key, entry.alternatives);
      }
    }
    return map;
  }, [result]);

  const diffTokens = useMemo(() => {
    if (outputTab !== "diff" || !inputText || !outputText) return [];
    return computeWordDiff(inputText, outputText);
  }, [outputTab, inputText, outputText]);

  async function handleParaphrase() {
    const trimmed = inputText.trim();
    if (!trimmed) {
      setError("Enter or paste text on the left before paraphrasing.");
      return;
    }
    setError(null);
    setSynonymMenu(null);
    setActiveSentenceIdx(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/paraphrase", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          mode,
          customTone: mode === "Custom" ? customTone : "",
          wordLevel,
          synonymLevel,
          frozenWords,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to paraphrase text.");
      }
      setResult(data as ParaphraseResult);
      setOutputText(data.paraphrased || "");
      setOutputTab("interactive");
      onSaveHistory({
        mode: mode === "Custom" && customTone.trim() ? `Custom: ${customTone.trim()}` : mode,
        wordLevel,
        customTone: mode === "Custom" ? customTone.trim() : undefined,
        synonymLevel,
        originalText: trimmed,
        resultText: data.paraphrased || "",
        summaryNote: data.summaryNote,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to paraphrase text right now.");
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    function handleShortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        if (!isLoading && inputText.trim()) {
          void handleParaphrase();
        }
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  });

  async function handlePaste() {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        setInputText(clip);
        setError(null);
      }
    } catch {
      setError("Clipboard access was blocked. Press Ctrl+V / ⌘V directly in the input pane.");
    }
  }

  function handleLoadSample() {
    const sample = SAMPLE_PASSAGES[sampleIndex % SAMPLE_PASSAGES.length];
    setInputText(sample.text);
    setSampleIndex((prev) => prev + 1);
    setError(null);
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      setError("Please upload a plain text or markdown file under 500 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setInputText(reader.result.slice(0, 50000));
        setError(null);
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  async function handleCopy() {
    if (!outputText) return;
    await navigator.clipboard.writeText(outputText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  function handleUseAsInput() {
    if (!outputText.trim()) return;
    setInputText(outputText);
    setOutputText("");
    setResult(null);
    setSynonymMenu(null);
    setActiveSentenceIdx(null);
  }

  async function handleWordClick(
    e: React.MouseEvent<HTMLButtonElement>,
    word: string,
    paragraphText: string,
    paragraphIndex: number,
    rawTokenIndex: number
  ) {
    const cleanKey = normalizeWordKey(word);
    if (!cleanKey || cleanKey.length < 2) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const cachedAlts = synonymLookup.get(cleanKey);

    if (cachedAlts && cachedAlts.length > 0) {
      setSynonymMenu({
        word,
        rawTokenIndex,
        paragraphIndex,
        sentence: paragraphText,
        rect,
        alternatives: cachedAlts.map((alt) => preserveCasing(word, alt)),
        isLoading: false,
      });
      return;
    }

    setSynonymMenu({
      word,
      rawTokenIndex,
      paragraphIndex,
      sentence: paragraphText,
      rect,
      alternatives: [],
      isLoading: true,
    });

    try {
      const res = await fetch("/api/synonyms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          word,
          sentence: paragraphText.slice(0, 900),
          mode: mode === "Custom" && customTone ? customTone : mode,
          wordLevel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to fetch synonyms.");
      }
      const list = Array.isArray(data.alternatives)
        ? data.alternatives.map((alt: string) => preserveCasing(word, alt))
        : [];
      setSynonymMenu((prev) =>
        prev && prev.paragraphIndex === paragraphIndex && prev.rawTokenIndex === rawTokenIndex
          ? { ...prev, alternatives: list, partOfSpeech: data.partOfSpeech, isLoading: false }
          : prev
      );
    } catch (err) {
      setSynonymMenu((prev) =>
        prev && prev.paragraphIndex === paragraphIndex && prev.rawTokenIndex === rawTokenIndex
          ? {
              ...prev,
              isLoading: false,
              error: err instanceof Error ? err.message : "Could not load synonyms.",
            }
          : prev
      );
    }
  }

  function handleApplySynonym(replacement: string) {
    if (!synonymMenu) return;
    const paragraphs = outputText.split(/\n{2,}/);
    const target = paragraphs[synonymMenu.paragraphIndex];
    if (target === undefined) return;

    const tokens = target.match(/\s+|[\p{L}\p{N}'’-]+|[^\s\p{L}\p{N}'’-]+/gu) ?? [];
    if (tokens[synonymMenu.rawTokenIndex] !== undefined) {
      tokens[synonymMenu.rawTokenIndex] = replacement;
      paragraphs[synonymMenu.paragraphIndex] = tokens.join("");
      setOutputText(paragraphs.join("\n\n"));
    }
    setSynonymMenu(null);
  }

  function handleFreezeFromMenu(word: string) {
    const cleaned = word.trim();
    if (!cleaned) return;
    if (!frozenWords.some((w) => w.toLowerCase() === cleaned.toLowerCase())) {
      setFrozenWords([...frozenWords, cleaned]);
    }
    setSynonymMenu(null);
  }

  function handleSwapSentence(sentence: SentenceBreakdown, chosen: string) {
    if (!outputText) return;
    const idx = outputText.indexOf(sentence.rewritten);
    if (idx !== -1) {
      const next =
        outputText.slice(0, idx) + chosen + outputText.slice(idx + sentence.rewritten.length);
      setOutputText(next);
    }
    if (result) {
      const updatedSentences = result.sentences.map((s) =>
        s === sentence
          ? {
              ...s,
              rewritten: chosen,
              alternatives: [sentence.rewritten, ...sentence.alternatives.filter((a) => a !== chosen)],
            }
          : s
      );
      setResult({ ...result, sentences: updatedSentences });
    }
    setActiveSentenceIdx(null);
  }

  const wordDelta = outputStats.words - inputStats.words;
  const wordDeltaPct =
    inputStats.words > 0 && outputStats.words > 0
      ? Math.round((wordDelta / inputStats.words) * 100)
      : 0;

  const editorFontClass = useSerif ? "font-serif text-[16.5px]" : "font-sans text-[15.5px]";

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Compact editorial intro */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#14171a] text-balance sm:text-[28px] dark:text-[#eef1ef]">
            Paraphrase and rewrite with precision
          </h1>
          <p className="mt-1 text-sm text-[#5a626a] dark:text-[#98a39d]">
            Switch tones, lock key terms, click any word for contextual synonyms, or compare edits inline.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setUseSerif((prev) => !prev)}
            title="Toggle editor reading typeface"
            className="shrink-0 whitespace-nowrap rounded-lg border border-[#dfe2e5] bg-white px-3 py-1.5 text-xs font-medium text-[#495057] transition-colors hover:bg-[#f6f7f8] dark:border-[#2c3430] dark:bg-[#191f1c] dark:text-[#c7d0cb] dark:hover:bg-[#222a26]"
          >
            {useSerif ? "Serif prose" : "Sans prose"}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#dfe2e5] bg-white text-[#495057] transition-colors hover:bg-[#f6f7f8] dark:border-[#2c3430] dark:bg-[#191f1c] dark:text-[#c7d0cb] dark:hover:bg-[#222a26]"
          >
            {theme === "dark" ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {/* Mode Bar & Controls Strip — Single clean elevated surface */}
      <div className="overflow-visible rounded-2xl border border-[#e0e3e6] bg-white shadow-[0_1px_3px_rgba(16,24,40,0.04)] dark:border-[#242c28] dark:bg-[#141917] dark:shadow-none">
        {/* Top Row: Rewrite Modes */}
        <div className="flex flex-col gap-3 border-b border-[#eceef0] px-4 py-3 xl:flex-row xl:items-center xl:justify-between dark:border-[#242c28]">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            <span className="mr-2 shrink-0 text-xs font-medium text-[#667079] dark:text-[#8f9b94]">
              Mode
            </span>
            {REWRITE_MODES.map((m) => {
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  title={m.description}
                  onClick={() => setMode(m.id)}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#146c43] ${
                    active
                      ? "bg-[#eaf4ee] text-[#0f5334] font-semibold dark:bg-[#1c3226] dark:text-[#7ee2ad]"
                      : "text-[#4f565e] hover:bg-[#f3f4f6] hover:text-[#14171a] dark:text-[#a2ada7] dark:hover:bg-[#1f2622] dark:hover:text-[#eef1ef]"
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap shrink-0 items-center gap-3 border-t border-[#f0f2f4] pt-2.5 xl:border-t-0 xl:pt-0 dark:border-[#222a26]">
            {/* Word / Vocabulary Level Selector */}
            <div className="flex items-center gap-2">
              <label
                htmlFor="word-level-select"
                className="whitespace-nowrap text-xs font-medium text-[#667079] dark:text-[#8f9b94]"
              >
                Word level
              </label>
              <select
                id="word-level-select"
                value={wordLevel}
                onChange={(e) => setWordLevel(e.target.value as WordLevel)}
                className="rounded-lg border border-[#dfe2e5] bg-white px-2 py-1 text-xs font-medium text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2c3430] dark:bg-[#191f1c] dark:text-[#eef1ef] dark:focus:border-[#42b579]"
              >
                {WORD_LEVELS.map((lvl) => (
                  <option key={lvl.id} value={lvl.id} title={lvl.hint}>
                    {lvl.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Synonym / Change Intensity Slider */}
            <div className="flex items-center gap-2">
              <label
                htmlFor="intensity-slider"
                className="whitespace-nowrap text-xs font-medium text-[#667079] dark:text-[#8f9b94]"
              >
                Changes
              </label>
              <input
                id="intensity-slider"
                type="range"
                min={1}
                max={4}
                step={1}
                value={synonymLevel}
                onChange={(e) => setSynonymLevel(Number(e.target.value) as SynonymLevel)}
                className="reword-slider w-20"
              />
              <span className="w-16 font-mono text-[11px] font-medium text-[#14171a] tabular-nums dark:text-[#d5ddd8]">
                {SYNONYM_LEVEL_LABELS[synonymLevel]}
              </span>
            </div>

            <FreezeWordsPopover frozenWords={frozenWords} onChange={setFrozenWords} />
          </div>
        </div>

        {/* Optional Custom Tone Input Row */}
        {mode === "Custom" && (
          <div className="flex flex-col gap-2 border-b border-[#eceef0] bg-[#fafbfb] px-4 py-2.5 sm:flex-row sm:items-center dark:border-[#242c28] dark:bg-[#111614]">
            <label
              htmlFor="custom-tone-input"
              className="shrink-0 text-xs font-medium text-[#495057] dark:text-[#b5c0ba]"
            >
              Custom style
            </label>
            <input
              id="custom-tone-input"
              type="text"
              value={customTone}
              onChange={(e) => setCustomTone(e.target.value)}
              placeholder="Describe the tone or voice — e.g. confident pitch deck, witty editorial column, empathetic support reply"
              className="min-w-0 flex-1 rounded-lg border border-[#d6dade] bg-white px-3 py-1.5 text-xs text-[#14171a] placeholder:text-[#868e96] focus:border-[#146c43] focus:outline-none dark:border-[#2d3631] dark:bg-[#171d1a] dark:text-[#eef1ef] dark:placeholder:text-[#6d7872] dark:focus:border-[#42b579]"
            />
          </div>
        )}

        {/* Dual-Pane Writing Surface */}
        <div className="grid grid-cols-1 divide-y divide-[#eceef0] lg:grid-cols-2 lg:divide-x lg:divide-y-0 dark:divide-[#242c28]">
          {/* Left Pane: Original Input */}
          <section aria-label="Original text" className="flex min-h-[430px] flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-[#f0f2f4] px-4 py-2.5 dark:border-[#202723]">
              <span className="text-xs font-semibold text-[#3c4248] dark:text-[#c7d0cb]">
                Original text
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleLoadSample}
                  className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-[#525866] transition-colors hover:bg-[#f2f4f5] hover:text-[#14171a] dark:text-[#98a39d] dark:hover:bg-[#202723] dark:hover:text-[#eef1ef]"
                >
                  <FileText className="h-3.5 w-3.5" />
                  <span>Try sample</span>
                </button>
                <button
                  type="button"
                  onClick={handlePaste}
                  className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium text-[#525866] transition-colors hover:bg-[#f2f4f5] hover:text-[#14171a] dark:text-[#98a39d] dark:hover:bg-[#202723] dark:hover:text-[#eef1ef]"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>Paste</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".txt,.md,text/plain,text/markdown"
                  className="hidden"
                  onChange={handleFileUpload}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload .txt or .md file"
                  aria-label="Upload text file"
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#525866] transition-colors hover:bg-[#f2f4f5] hover:text-[#14171a] dark:text-[#98a39d] dark:hover:bg-[#202723] dark:hover:text-[#eef1ef]"
                >
                  <Upload className="h-3.5 w-3.5" />
                </button>
                {inputText && (
                  <button
                    type="button"
                    onClick={() => {
                      setInputText("");
                      setError(null);
                    }}
                    title="Clear input text"
                    aria-label="Clear input text"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#525866] transition-colors hover:bg-[#fef2f2] hover:text-[#b42318] dark:text-[#98a39d] dark:hover:bg-[#2b1a19] dark:hover:text-[#fda29b]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Paste or type your passage here to paraphrase and rewrite in your chosen style…"
              spellCheck
              className={`min-h-[320px] w-full flex-1 resize-none bg-transparent px-5 py-4 leading-[1.7] text-[#14171a] placeholder:text-[#939ba3] focus:outline-none dark:text-[#eef1ef] dark:placeholder:text-[#5d6862] ${editorFontClass}`}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f0f2f4] px-4 py-3 dark:border-[#202723]">
              <div className="flex items-center gap-2 font-mono text-xs text-[#667079] tabular-nums dark:text-[#8f9b94]">
                <span>{inputStats.words} words</span>
                <span aria-hidden="true">·</span>
                <span>{inputStats.characters.toLocaleString()} chars</span>
                <span aria-hidden="true" className="hidden sm:inline">·</span>
                <span className="hidden sm:inline">{formatReadingTime(inputStats.readingSeconds)}</span>
              </div>

              <div className="flex items-center gap-2.5">
                <span className="hidden text-[11px] text-[#7c858e] sm:inline dark:text-[#7a8680]">
                  ⌘ / Ctrl + Enter
                </span>
                <button
                  type="button"
                  onClick={() => void handleParaphrase()}
                  disabled={isLoading || !inputText.trim()}
                  className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-[#146c43] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0f5334] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#146c43] dark:bg-[#2a8a59] dark:hover:bg-[#339f68]"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Paraphrasing…</span>
                    </>
                  ) : (
                    <span>{outputText ? "Rephrase" : "Paraphrase"}</span>
                  )}
                </button>
              </div>
            </div>
          </section>

          {/* Right Pane: Paraphrased Output */}
          <section
            aria-label="Paraphrased text"
            className="flex min-h-[430px] flex-col bg-[#fafbfb] dark:bg-[#111614]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0f2f4] px-4 py-2 dark:border-[#202723]">
              <div className="flex items-center gap-1 rounded-lg bg-[#eff1f3] p-0.5 dark:bg-[#1a211d]">
                {(
                  [
                    { id: "interactive", label: "Rewrite" },
                    { id: "diff", label: "Diff" },
                    { id: "edit", label: "Edit" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setOutputTab(tab.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      outputTab === tab.id
                        ? "bg-white text-[#14171a] shadow-xs dark:bg-[#28322c] dark:text-[#eef1ef]"
                        : "text-[#5a626a] hover:text-[#14171a] dark:text-[#909c95] dark:hover:text-[#eef1ef]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                {outputTab === "interactive" && outputText && (
                  <button
                    type="button"
                    onClick={() => setHighlightChanges((prev) => !prev)}
                    className={`shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors ${
                      highlightChanges
                        ? "text-[#0f5334] bg-[#eaf4ee] dark:bg-[#1b3024] dark:text-[#7ee2ad]"
                        : "text-[#5a626a] hover:bg-[#eceef0] dark:text-[#98a39d] dark:hover:bg-[#1f2622]"
                    }`}
                  >
                    {highlightChanges ? "Highlights on" : "Highlights off"}
                  </button>
                )}
                {result?.detectedTone && result?.appliedTone && (
                  <span className="hidden text-xs text-[#667079] sm:inline dark:text-[#8f9b94]">
                    {result.detectedTone} → {result.appliedTone}
                  </span>
                )}
              </div>
            </div>

            {/* Output Body */}
            <div className="relative min-h-[320px] flex-1 overflow-y-auto px-5 py-4">
              {error && (
                <div className="mb-4 flex items-start justify-between gap-3 rounded-xl border border-[#f5c2c0] bg-[#fef3f2] px-3.5 py-2.5 text-xs text-[#b42318] dark:border-[#5b2a27] dark:bg-[#2a1716] dark:text-[#fda29b]">
                  <p className="leading-relaxed">{error}</p>
                  <button
                    type="button"
                    onClick={() => void handleParaphrase()}
                    className="flex shrink-0 items-center gap-1 font-semibold underline-offset-2 hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Retry
                  </button>
                </div>
              )}

              {isLoading ? (
                <div className="space-y-3 pt-1" aria-busy="true" aria-label="Generating rewrite">
                  <div className="h-4 w-[92%] animate-pulse rounded bg-[#e8ebee] dark:bg-[#222a26]" />
                  <div className="h-4 w-[98%] animate-pulse rounded bg-[#e8ebee] dark:bg-[#222a26]" />
                  <div className="h-4 w-[84%] animate-pulse rounded bg-[#e8ebee] dark:bg-[#222a26]" />
                  <div className="h-4 w-[90%] animate-pulse rounded bg-[#e8ebee] dark:bg-[#222a26]" />
                  <div className="h-4 w-[62%] animate-pulse rounded bg-[#e8ebee] dark:bg-[#222a26]" />
                </div>
              ) : !outputText ? (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center">
                  <p className="font-display text-base font-medium text-[#3c4248] dark:text-[#b8c4bd]">
                    Your rewritten passage appears here
                  </p>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#6b737c] dark:text-[#86928b]">
                    Choose a tone above and press Paraphrase. Click any rewritten word afterwards to swap synonyms in context.
                  </p>
                  {!inputText && (
                    <button
                      type="button"
                      onClick={handleLoadSample}
                      className="mt-4 rounded-lg border border-[#d6dade] bg-white px-3.5 py-1.5 text-xs font-medium text-[#14171a] transition-colors hover:bg-[#f3f4f6] dark:border-[#2e3832] dark:bg-[#191f1c] dark:text-[#eef1ef] dark:hover:bg-[#232b27]"
                    >
                      Load a sample passage
                    </button>
                  )}
                </div>
              ) : outputTab === "edit" ? (
                <textarea
                  value={outputText}
                  onChange={(e) => setOutputText(e.target.value)}
                  className={`h-full min-h-[280px] w-full resize-none bg-transparent leading-[1.7] text-[#14171a] focus:outline-none dark:text-[#eef1ef] ${editorFontClass}`}
                />
              ) : outputTab === "diff" ? (
                <div className={`leading-[1.75] whitespace-pre-wrap ${editorFontClass}`}>
                  {diffTokens.map((token, idx) => {
                    if (token.type === "removed") {
                      return (
                        <del
                          key={idx}
                          className="rounded-sm bg-[#fee4e2] px-0.5 text-[#912018] line-through decoration-[#d92d20]/60 dark:bg-[#3a1d1b] dark:text-[#fda29b]"
                        >
                          {token.value}
                        </del>
                      );
                    }
                    if (token.type === "added") {
                      return (
                        <ins
                          key={idx}
                          className="rounded-sm bg-[#dcf2e6] px-0.5 text-[#0f5334] no-underline dark:bg-[#193326] dark:text-[#7ee2ad]"
                        >
                          {token.value}
                        </ins>
                      );
                    }
                    return (
                      <span key={idx} className="text-[#4a525a] dark:text-[#b4c0b9]">
                        {token.value}
                      </span>
                    );
                  })}
                </div>
              ) : (
                <div className={`space-y-4 leading-[1.75] text-[#14171a] dark:text-[#eef1ef] ${editorFontClass}`}>
                  {outputText.split(/\n{2,}/).map((paragraph, pIdx) => {
                    const tokens =
                      paragraph.match(/\s+|[\p{L}\p{N}'’-]+|[^\s\p{L}\p{N}'’-]+/gu) ?? [];
                    return (
                      <p key={pIdx}>
                        {tokens.map((token, tIdx) => {
                          if (/^\s+$/.test(token)) {
                            return <span key={tIdx}>{token}</span>;
                          }
                          if (!/[\p{L}\p{N}]/u.test(token)) {
                            return <span key={tIdx}>{token}</span>;
                          }

                          const key = normalizeWordKey(token);
                          const isFrozen = frozenWords.some((fw) => fw.toLowerCase() === token.toLowerCase());
                          const hasCachedSyn = synonymLookup.has(key);
                          const isChangedWord = key.length > 2 && !originalWordSet.has(key);
                          const showHighlight = highlightChanges && (isChangedWord || hasCachedSyn) && !isFrozen;

                          return (
                            <button
                              key={tIdx}
                              type="button"
                              onClick={(e) => void handleWordClick(e, token, paragraph, pIdx, tIdx)}
                              title={isFrozen ? "Frozen word" : "Click for synonyms"}
                              className={`inline cursor-pointer rounded-sm text-left transition-colors hover:bg-[#eaf4ee] hover:text-[#0f5334] dark:hover:bg-[#1f3328] dark:hover:text-[#7ee2ad] ${
                                isFrozen
                                  ? "underline decoration-dotted decoration-[#667079]/70 underline-offset-4"
                                  : showHighlight
                                    ? hasCachedSyn
                                      ? "underline decoration-[#146c43]/60 decoration-[1.5px] underline-offset-4 dark:decoration-[#42b579]/70"
                                      : "text-[#0f5334] dark:text-[#7ee2ad]"
                                    : ""
                              }`}
                            >
                              {token}
                            </button>
                          );
                        })}
                      </p>
                    );
                  })}

                  {/* Sentence-level alternate phrasings */}
                  {result?.sentences && result.sentences.some((s) => s.alternatives?.length > 0) && (
                    <div className="mt-6 border-t border-[#e7eaed] pt-4 dark:border-[#242c28]">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="font-sans text-xs font-semibold text-[#495057] dark:text-[#a8b4ad]">
                          Alternate sentence phrasings
                        </span>
                        <span className="font-sans text-[11px] text-[#757e86] dark:text-[#7d8882]">
                          Click a sentence to swap
                        </span>
                      </div>
                      <div className="space-y-1.5 font-sans">
                        {result.sentences.map((sentence, idx) => {
                          const expanded = activeSentenceIdx === idx;
                          return (
                            <div
                              key={idx}
                              className="rounded-lg border border-[#e6e9ec] bg-white dark:border-[#252d29] dark:bg-[#151b18]"
                            >
                              <button
                                type="button"
                                onClick={() => setActiveSentenceIdx(expanded ? null : idx)}
                                className="flex w-full items-start justify-between gap-3 px-3 py-2 text-left text-xs text-[#282f36] transition-colors hover:bg-[#f7f8f9] dark:text-[#d7dfda] dark:hover:bg-[#1c231f]"
                              >
                                <span className="line-clamp-2 leading-relaxed">{sentence.rewritten}</span>
                                <span className="shrink-0 text-[11px] font-medium text-[#146c43] dark:text-[#42b579]">
                                  {expanded ? "Hide" : `${sentence.alternatives.length} options`}
                                </span>
                              </button>
                              {expanded && (
                                <div className="space-y-1 border-t border-[#eceef0] px-2.5 py-2 dark:border-[#242c28]">
                                  {sentence.alternatives.map((alt, aIdx) => (
                                    <button
                                      key={aIdx}
                                      type="button"
                                      onClick={() => handleSwapSentence(sentence, alt)}
                                      className="block w-full rounded-md px-2.5 py-1.5 text-left text-xs leading-relaxed text-[#454d55] transition-colors hover:bg-[#eaf4ee] hover:text-[#0f5334] dark:text-[#b7c3bc] dark:hover:bg-[#1c3025] dark:hover:text-[#7ee2ad]"
                                    >
                                      {alt}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {result?.summaryNote && (
                    <p className="border-t border-[#e7eaed] pt-3 font-sans text-xs text-[#5f6871] dark:border-[#242c28] dark:text-[#919d96]">
                      {result.summaryNote}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Output Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f0f2f4] px-4 py-3 dark:border-[#202723]">
              <div className="flex items-center gap-2 font-mono text-xs text-[#667079] tabular-nums dark:text-[#8f9b94]">
                <span>{outputStats.words} words</span>
                {inputStats.words > 0 && outputStats.words > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {wordDelta > 0 ? `+${wordDeltaPct}%` : `${wordDeltaPct}%`} length
                    </span>
                  </>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {outputText && (
                  <>
                    <button
                      type="button"
                      onClick={handleUseAsInput}
                      title="Move output into input pane to refine further"
                      className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#dfe2e5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#3c4248] transition-colors hover:bg-[#f3f4f6] dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#cdd6d1] dark:hover:bg-[#232b27]"
                    >
                      <ArrowLeftRight className="h-3.5 w-3.5" />
                      <span>Use as input</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadTextFile("inkalchemy-output.txt", outputText)}
                      aria-label="Download output as text file"
                      title="Download .txt"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#dfe2e5] bg-white text-[#3c4248] transition-colors hover:bg-[#f3f4f6] dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#cdd6d1] dark:hover:bg-[#232b27]"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy()}
                      className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#146c43] bg-[#eaf4ee] px-3 py-1.5 text-xs font-semibold text-[#0f5334] transition-colors hover:bg-[#d8ebdf] dark:border-[#2e6b4a] dark:bg-[#182e22] dark:text-[#7ee2ad] dark:hover:bg-[#1f3b2c]"
                    >
                      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copied ? "Copied" : "Copy"}</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* Real Computed Readability & Change Metrics Strip (unboxed, typographic) */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-[#e3e5e7] pt-4 text-xs dark:border-[#242b27]">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[#5a626a] dark:text-[#98a39d]">
          <span>
            Words{" "}
            <strong className="ml-1 font-mono font-medium text-[#14171a] tabular-nums dark:text-[#eef1ef]">
              {inputStats.words} → {outputStats.words}
            </strong>
          </span>
          <span>
            Sentences{" "}
            <strong className="ml-1 font-mono font-medium text-[#14171a] tabular-nums dark:text-[#eef1ef]">
              {inputStats.sentences} → {outputStats.sentences}
            </strong>
          </span>
          <span>
            Avg word length{" "}
            <strong className="ml-1 font-mono font-medium text-[#14171a] tabular-nums dark:text-[#eef1ef]">
              {inputStats.avgWordLength.toFixed(1)} → {outputStats.avgWordLength.toFixed(1)}
            </strong>
          </span>
          <span>
            Vocabulary changed{" "}
            <strong className="ml-1 font-mono font-medium text-[#14171a] tabular-nums dark:text-[#eef1ef]">
              {outputText ? `${changePercent}%` : "—"}
            </strong>
          </span>
        </div>

        <p className="text-xs text-[#6e7780] dark:text-[#84908a]">
          Click any word in Rewrite view to swap contextual synonyms
        </p>
      </div>

      {synonymMenu && (
        <SynonymPopover
          word={synonymMenu.word}
          rect={synonymMenu.rect}
          alternatives={synonymMenu.alternatives}
          partOfSpeech={synonymMenu.partOfSpeech}
          isLoading={synonymMenu.isLoading}
          error={synonymMenu.error}
          onReplace={handleApplySynonym}
          onFreeze={handleFreezeFromMenu}
          onClose={() => setSynonymMenu(null)}
          isFrozen={frozenWords.some((w) => w.toLowerCase() === synonymMenu.word.toLowerCase())}
        />
      )}
    </div>
  );
}
