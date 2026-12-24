import { useState } from "react";
import { ArrowUpRight, Check, Copy, FileText, Loader2, RotateCcw } from "lucide-react";
import {
  REWRITE_MODES,
  SAMPLE_PASSAGES,
  SYNONYM_LEVEL_LABELS,
  WORD_LEVELS,
  type CompareResult,
  type RewriteMode,
  type SynonymLevel,
  type WordLevel,
} from "../types";
import { computeChangePercent, getTextStats } from "../utils/text";

interface CompareViewProps {
  sharedText: string;
  setSharedText: (text: string) => void;
  wordLevel: WordLevel;
  setWordLevel: (level: WordLevel) => void;
  synonymLevel: SynonymLevel;
  setSynonymLevel: (level: SynonymLevel) => void;
  onOpenInEditor: (original: string, rewritten: string, mode: RewriteMode) => void;
  onSaveHistory: (entry: {
    mode: string;
    wordLevel?: WordLevel;
    synonymLevel: SynonymLevel;
    originalText: string;
    resultText: string;
    summaryNote?: string;
  }) => void;
}

const COMPARE_CANDIDATES: RewriteMode[] = REWRITE_MODES.map((m) => m.id).filter(
  (m): m is RewriteMode => m !== "Custom"
);

export function CompareView({
  sharedText,
  setSharedText,
  wordLevel,
  setWordLevel,
  synonymLevel,
  setSynonymLevel,
  onOpenInEditor,
  onSaveHistory,
}: CompareViewProps) {
  const [selectedModes, setSelectedModes] = useState<RewriteMode[]>([
    "Formal",
    "Simple",
    "Creative",
    "Shorten",
  ]);
  const [result, setResult] = useState<CompareResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedMode, setCopiedMode] = useState<string | null>(null);

  const sourceStats = getTextStats(sharedText);

  function toggleMode(target: RewriteMode) {
    setSelectedModes((prev) => {
      if (prev.includes(target)) {
        return prev.length > 1 ? prev.filter((m) => m !== target) : prev;
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), target];
      }
      return [...prev, target];
    });
  }

  async function handleCompare() {
    const trimmed = sharedText.trim();
    if (!trimmed) {
      setError("Enter a passage above before comparing tones.");
      return;
    }
    setError(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/compare", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          modes: selectedModes,
          wordLevel,
          synonymLevel,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to compare tones.");
      }
      setResult(data as CompareResult);
      const firstVariant = (data as CompareResult).variants?.[0];
      if (firstVariant) {
        onSaveHistory({
          mode: `Compare (${selectedModes.join(", ")})`,
          wordLevel,
          synonymLevel,
          originalText: trimmed,
          resultText: firstVariant.rewritten,
          summaryNote: `${data.variants.length} tone variants generated side by side.`,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate comparisons.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCopyVariant(modeName: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedMode(modeName);
    window.setTimeout(() => setCopiedMode((prev) => (prev === modeName ? null : prev)), 1800);
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-5">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#14171a] sm:text-[28px] dark:text-[#eef1ef]">
          Compare tones side by side
        </h1>
        <p className="mt-1 text-sm text-[#5a626a] dark:text-[#98a39d]">
          Pick up to four styles and generate parallel rewrites from a single passage.
        </p>
      </div>

      {/* Input & Controls Container */}
      <div className="rounded-2xl border border-[#e0e3e6] bg-white shadow-[0_1px_3px_rgba(16,24,40,0.04)] dark:border-[#242c28] dark:bg-[#141917] dark:shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eceef0] px-4 py-3 dark:border-[#242c28]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-[#667079] dark:text-[#8f9b94]">
              Tones ({selectedModes.length}/4)
            </span>
            {COMPARE_CANDIDATES.map((m) => {
              const active = selectedModes.includes(m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => toggleMode(m)}
                  className={`shrink-0 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#eaf4ee] text-[#0f5334] font-semibold dark:bg-[#1c3226] dark:text-[#7ee2ad]"
                      : "text-[#4f565e] hover:bg-[#f3f4f6] dark:text-[#a2ada7] dark:hover:bg-[#1f2622]"
                  }`}
                >
                  {m}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label htmlFor="compare-word-level" className="text-xs font-medium text-[#667079] dark:text-[#8f9b94]">
                Word level
              </label>
              <select
                id="compare-word-level"
                value={wordLevel}
                onChange={(e) => setWordLevel(e.target.value as WordLevel)}
                className="rounded-lg border border-[#dfe2e5] bg-white px-2 py-1 text-xs font-medium text-[#14171a] focus:border-[#146c43] focus:outline-none dark:border-[#2c3430] dark:bg-[#191f1c] dark:text-[#eef1ef] dark:focus:border-[#42b579]"
              >
                {WORD_LEVELS.map((lvl) => (
                  <option key={lvl.id} value={lvl.id}>
                    {lvl.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="compare-slider" className="text-xs font-medium text-[#667079] dark:text-[#8f9b94]">
                Changes
              </label>
              <input
                id="compare-slider"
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
          </div>
        </div>

        <textarea
          value={sharedText}
          onChange={(e) => setSharedText(e.target.value)}
          rows={5}
          placeholder="Paste a paragraph to see how it reads across multiple tones simultaneously…"
          className="w-full resize-y bg-transparent px-5 py-4 text-[15px] leading-[1.65] text-[#14171a] placeholder:text-[#939ba3] focus:outline-none dark:text-[#eef1ef] dark:placeholder:text-[#5d6862]"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f0f2f4] px-4 py-3 dark:border-[#202723]">
          <div className="flex items-center gap-3">
            <span className="font-mono text-xs text-[#667079] tabular-nums dark:text-[#8f9b94]">
              {sourceStats.words} words
            </span>
            <button
              type="button"
              onClick={() => setSharedText(SAMPLE_PASSAGES[0].text)}
              className="flex items-center gap-1 text-xs font-medium text-[#525866] hover:text-[#14171a] dark:text-[#98a39d] dark:hover:text-[#eef1ef]"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>Use sample</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleCompare()}
            disabled={isLoading || !sharedText.trim()}
            className="flex items-center gap-2 whitespace-nowrap rounded-lg bg-[#146c43] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0f5334] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#2a8a59] dark:hover:bg-[#339f68]"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Generating {selectedModes.length} variants…</span>
              </>
            ) : (
              <span>Compare {selectedModes.length} tones</span>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#f5c2c0] bg-[#fef3f2] px-4 py-3 text-xs text-[#b42318] dark:border-[#5b2a27] dark:bg-[#2a1716] dark:text-[#fda29b]">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void handleCompare()}
            className="flex shrink-0 items-center gap-1 font-semibold hover:underline"
          >
            <RotateCcw className="h-3 w-3" />
            Retry
          </button>
        </div>
      )}

      {/* Results Grid */}
      {isLoading && (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {selectedModes.map((m) => (
            <div
              key={m}
              className="rounded-2xl border border-[#e0e3e6] bg-white p-5 dark:border-[#242c28] dark:bg-[#141917]"
            >
              <div className="mb-3 h-4 w-24 animate-pulse rounded bg-[#e8ebee] dark:bg-[#222a26]" />
              <div className="space-y-2.5">
                <div className="h-3.5 w-full animate-pulse rounded bg-[#eceef0] dark:bg-[#1d2420]" />
                <div className="h-3.5 w-[92%] animate-pulse rounded bg-[#eceef0] dark:bg-[#1d2420]" />
                <div className="h-3.5 w-[78%] animate-pulse rounded bg-[#eceef0] dark:bg-[#1d2420]" />
              </div>
            </div>
          ))}
        </div>
      )}

      {!isLoading && result?.variants && result.variants.length > 0 && (
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
          {result.variants.map((variant) => {
            const vStats = getTextStats(variant.rewritten);
            const changed = computeChangePercent(sharedText, variant.rewritten);
            const isCopied = copiedMode === variant.mode;
            return (
              <article
                key={variant.mode}
                className="flex flex-col rounded-2xl border border-[#e0e3e6] bg-white p-5 shadow-[0_1px_2px_rgba(16,24,40,0.03)] dark:border-[#242c28] dark:bg-[#141917] dark:shadow-none"
              >
                <div className="mb-3 flex items-baseline justify-between gap-3 border-b border-[#f0f2f4] pb-2.5 dark:border-[#212824]">
                  <h2 className="font-display text-base font-semibold text-[#14171a] dark:text-[#eef1ef]">
                    {variant.mode}
                  </h2>
                  <div className="flex items-center gap-2 font-mono text-[11px] text-[#667079] tabular-nums dark:text-[#8f9b94]">
                    <span>{vStats.words} words</span>
                    <span aria-hidden="true">·</span>
                    <span>{changed}% changed</span>
                  </div>
                </div>

                <p className="flex-1 whitespace-pre-wrap text-[14.5px] leading-[1.7] text-[#1f2428] dark:text-[#dde4e0]">
                  {variant.rewritten}
                </p>

                <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#f0f2f4] pt-3 dark:border-[#212824]">
                  <span className="truncate text-xs text-[#667079] dark:text-[#8f9b94]">
                    {variant.note}
                  </span>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onOpenInEditor(
                          sharedText,
                          variant.rewritten,
                          (COMPARE_CANDIDATES.includes(variant.mode as RewriteMode)
                            ? variant.mode
                            : "Standard") as RewriteMode
                        )
                      }
                      className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#525866] transition-colors hover:bg-[#f2f4f5] hover:text-[#14171a] dark:text-[#98a39d] dark:hover:bg-[#222a26] dark:hover:text-[#eef1ef]"
                    >
                      <span>Open</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopyVariant(variant.mode, variant.rewritten)}
                      className="flex items-center gap-1 rounded-md border border-[#dfe2e5] bg-white px-2.5 py-1 text-xs font-medium text-[#14171a] transition-colors hover:bg-[#f6f7f8] dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#eef1ef] dark:hover:bg-[#242d28]"
                    >
                      {isCopied ? <Check className="h-3 w-3 text-[#146c43] dark:text-[#42b579]" /> : <Copy className="h-3 w-3" />}
                      <span>{isCopied ? "Copied" : "Copy"}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
