import { useMemo, useState } from "react";
import { Check, Copy, Loader2, RotateCcw } from "lucide-react";
import type { EnglishDialect, GrammarResult } from "../types";
import { getTextStats } from "../utils/text";

interface GrammarViewProps {
  sharedText: string;
  setSharedText: (text: string) => void;
  onSaveHistory: (entry: {
    mode: string;
    originalText: string;
    resultText: string;
    summaryNote?: string;
  }) => void;
}

const DIALECTS: Array<{ id: EnglishDialect; label: string }> = [
  { id: "US", label: "US English" },
  { id: "UK", label: "UK English" },
  { id: "CA", label: "Canadian" },
  { id: "AU", label: "Australian" },
];

const SAMPLE_DRAFT =
  "Their are several reason why teams struggles to keep there writing clear and consistant. First, long sentences often bury the main point under to many qualifiers, which makes readers lose track. Second, writers sometimes forget to check subject-verb agreement, punctuation, and spelling before hitting send, its an easy mistake to make when working fast.";

export function GrammarView({ sharedText, setSharedText, onSaveHistory }: GrammarViewProps) {
  const [dialect, setDialect] = useState<EnglishDialect>("US");
  const [result, setResult] = useState<GrammarResult | null>(null);
  const [activeCategory, setActiveCategory] = useState<string>("All");
  const [appliedIndices, setAppliedIndices] = useState<Set<number>>(new Set());
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const stats = useMemo(() => getTextStats(sharedText), [sharedText]);

  const categories = useMemo(() => {
    if (!result?.issues) return [];
    const unique = new Set(result.issues.map((i) => i.category));
    return ["All", ...Array.from(unique)];
  }, [result]);

  const visibleIssues = useMemo(() => {
    if (!result?.issues) return [];
    return result.issues
      .map((issue, idx) => ({ issue, idx }))
      .filter(({ issue }) => activeCategory === "All" || issue.category === activeCategory);
  }, [result, activeCategory]);

  async function handleCheck() {
    const trimmed = sharedText.trim();
    if (!trimmed) {
      setError("Paste or type text to proofread.");
      return;
    }
    setError(null);
    setAppliedIndices(new Set());
    setActiveCategory("All");
    setIsLoading(true);
    try {
      const res = await fetch("/api/grammar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed, dialect }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to check grammar.");
      setResult(data as GrammarResult);
      onSaveHistory({
        mode: `Grammar (${dialect})`,
        originalText: trimmed,
        resultText: data.correctedText || trimmed,
        summaryNote: data.overallNote,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check grammar right now.");
    } finally {
      setIsLoading(false);
    }
  }

  function handleApplyOne(idx: number, original: string, suggested: string) {
    const pos = sharedText.indexOf(original);
    if (pos === -1) return;
    setSharedText(
      sharedText.slice(0, pos) + suggested + sharedText.slice(pos + original.length)
    );
    setAppliedIndices((prev) => new Set(prev).add(idx));
  }

  function handleFixAll() {
    if (!result?.correctedText) return;
    setSharedText(result.correctedText);
    const all = new Set(result.issues.map((_, i) => i));
    setAppliedIndices(all);
  }

  async function handleCopy() {
    if (!sharedText) return;
    await navigator.clipboard.writeText(sharedText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  const remainingCount = result
    ? result.issues.filter((_, i) => !appliedIndices.has(i)).length
    : 0;

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-5">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#14171a] sm:text-[28px] dark:text-[#eef1ef]">
          Grammar &amp; proofreading
        </h1>
        <p className="mt-1 text-sm text-[#5a626a] dark:text-[#98a39d]">
          Catch spelling, grammar, punctuation, and clarity issues and fix them one by one or all at once.
        </p>
      </div>

      <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-[#e0e3e6] bg-white shadow-[0_1px_3px_rgba(16,24,40,0.04)] lg:grid-cols-[1fr_380px] dark:border-[#242c28] dark:bg-[#141917] dark:shadow-none">
        {/* Left Editor */}
        <section className="flex min-h-[480px] flex-col border-b border-[#eceef0] lg:border-b-0 lg:border-r dark:border-[#242c28]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#f0f2f4] px-4 py-2.5 dark:border-[#202723]">
            <div className="flex items-center gap-1 rounded-lg bg-[#eff1f3] p-0.5 dark:bg-[#1a211d]">
              {DIALECTS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDialect(d.id)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    dialect === d.id
                      ? "bg-white text-[#14171a] shadow-xs dark:bg-[#28322c] dark:text-[#eef1ef]"
                      : "text-[#5a626a] hover:text-[#14171a] dark:text-[#909c95]"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setSharedText(SAMPLE_DRAFT);
                setResult(null);
              }}
              className="text-xs font-medium text-[#525866] hover:text-[#14171a] dark:text-[#98a39d] dark:hover:text-[#eef1ef]"
            >
              Try sample
            </button>
          </div>

          <textarea
            value={sharedText}
            onChange={(e) => setSharedText(e.target.value)}
            placeholder="Paste or type your writing here to check spelling, grammar, punctuation, and clarity…"
            spellCheck
            className="min-h-[360px] flex-1 resize-none bg-transparent px-5 py-4 text-[15.5px] leading-[1.75] text-[#14171a] placeholder:text-[#939ba3] focus:outline-none dark:text-[#eef1ef] dark:placeholder:text-[#5d6862]"
          />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#f0f2f4] px-4 py-3 dark:border-[#202723]">
            <span className="font-mono text-xs text-[#667079] tabular-nums dark:text-[#8f9b94]">
              {stats.words} words · {stats.sentences} sentences
            </span>

            <div className="flex items-center gap-2">
              {sharedText && (
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="flex items-center gap-1 rounded-lg border border-[#dfe2e5] bg-white px-3 py-2 text-xs font-medium text-[#3c4248] hover:bg-[#f3f4f6] dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#eef1ef]"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-[#146c43]" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleCheck()}
                disabled={isLoading || !sharedText.trim()}
                className="flex items-center gap-2 rounded-lg bg-[#146c43] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0f5334] disabled:opacity-50 dark:bg-[#2a8a59] dark:hover:bg-[#339f68]"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Checking…</span>
                  </>
                ) : (
                  <span>Check grammar</span>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* Right Suggestions Panel */}
        <aside className="flex max-h-[620px] flex-col bg-[#fafbfb] dark:bg-[#111614]">
          <div className="flex items-center justify-between border-b border-[#eceef0] px-4 py-3 dark:border-[#242c28]">
            <span className="text-xs font-semibold text-[#14171a] dark:text-[#eef1ef]">
              {result ? `Issues (${remainingCount})` : "Proofreading report"}
            </span>
            {result && remainingCount > 0 && (
              <button
                type="button"
                onClick={handleFixAll}
                className="text-xs font-semibold text-[#146c43] hover:underline dark:text-[#42b579]"
              >
                Fix all
              </button>
            )}
          </div>

          {categories.length > 2 && (
            <div className="flex gap-1 overflow-x-auto border-b border-[#eceef0] px-3 py-2 no-scrollbar dark:border-[#242c28]">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                    activeCategory === cat
                      ? "bg-[#eaf4ee] text-[#0f5334] font-semibold dark:bg-[#1c3226] dark:text-[#7ee2ad]"
                      : "text-[#5a626a] hover:bg-[#eff1f3] dark:text-[#98a39d]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-4">
            {error && (
              <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-[#f5c2c0] bg-[#fef3f2] px-3 py-2.5 text-xs text-[#b42318] dark:border-[#5b2a27] dark:bg-[#2a1716] dark:text-[#fda29b]">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => void handleCheck()}
                  className="flex shrink-0 items-center gap-1 font-semibold hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  Retry
                </button>
              </div>
            )}

            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((k) => (
                  <div
                    key={k}
                    className="h-20 animate-pulse rounded-xl bg-[#e9ecef] dark:bg-[#1d2420]"
                  />
                ))}
              </div>
            ) : !result ? (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center">
                <p className="font-display text-sm font-medium text-[#3c4248] dark:text-[#b8c4bd]">
                  Ready to proofread
                </p>
                <p className="mt-1 max-w-[240px] text-xs leading-relaxed text-[#6b737c] dark:text-[#86928b]">
                  Select your English dialect and click Check grammar to review suggestions line by line.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {result.overallNote && (
                  <p className="rounded-xl border border-[#e3e6e9] bg-white px-3.5 py-2.5 text-xs leading-relaxed text-[#3c4248] dark:border-[#28312c] dark:bg-[#161c19] dark:text-[#cdd6d1]">
                    {result.overallNote}
                  </p>
                )}

                {visibleIssues.length === 0 ? (
                  <p className="py-8 text-center text-xs font-medium text-[#146c43] dark:text-[#42b579]">
                    No issues found in this view. Your draft looks clean.
                  </p>
                ) : (
                  visibleIssues.map(({ issue, idx }) => {
                    const applied = appliedIndices.has(idx);
                    const canApply = !applied && sharedText.includes(issue.original);
                    return (
                      <div
                        key={idx}
                        className="rounded-xl border border-[#e3e6e9] bg-white p-3 text-xs dark:border-[#28312c] dark:bg-[#161c19]"
                      >
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#5f6871] dark:text-[#94a099]">
                            {issue.category}
                          </span>
                          {applied ? (
                            <span className="text-[11px] font-medium text-[#146c43] dark:text-[#42b579]">
                              Fixed
                            </span>
                          ) : (
                            canApply && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleApplyOne(idx, issue.original, issue.suggested)
                                }
                                className="font-semibold text-[#146c43] hover:underline dark:text-[#42b579]"
                              >
                                Accept
                              </button>
                            )
                          )}
                        </div>
                        <p className="rounded bg-[#fef2f2] px-2 py-1 text-[12px] text-[#912018] line-through dark:bg-[#331a18] dark:text-[#fda29b]">
                          {issue.original}
                        </p>
                        <p className="mt-1 rounded bg-[#eaf4ee] px-2 py-1 text-[12px] font-medium text-[#0f5334] dark:bg-[#182e22] dark:text-[#7ee2ad]">
                          {issue.suggested}
                        </p>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-[#5a626a] dark:text-[#939f98]">
                          {issue.reason}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
