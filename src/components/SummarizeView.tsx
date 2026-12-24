import { useState } from "react";
import { Check, Copy, Download, FileText, Loader2, RotateCcw } from "lucide-react";
import { SAMPLE_PASSAGES, type SummarizeResult } from "../types";
import { downloadTextFile, getTextStats } from "../utils/text";

interface SummarizeViewProps {
  sharedText: string;
  setSharedText: (text: string) => void;
  onSaveHistory: (entry: {
    mode: string;
    originalText: string;
    resultText: string;
    summaryNote?: string;
  }) => void;
}

export function SummarizeView({ sharedText, setSharedText, onSaveHistory }: SummarizeViewProps) {
  const [format, setFormat] = useState<"paragraph" | "bullets">("paragraph");
  const [length, setLength] = useState<"short" | "medium" | "detailed">("medium");
  const [result, setResult] = useState<SummarizeResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const inputStats = getTextStats(sharedText);
  const outputText = result
    ? format === "bullets"
      ? result.keyPoints.map((p) => `• ${p}`).join("\n")
      : result.summary
    : "";
  const outputStats = getTextStats(outputText);
  const reductionPct =
    inputStats.words > 0 && outputStats.words > 0
      ? Math.max(0, Math.round(((inputStats.words - outputStats.words) / inputStats.words) * 100))
      : 0;

  async function handleSummarize() {
    const trimmed = sharedText.trim();
    if (!trimmed) {
      setError("Paste an article, memo, or passage to summarize.");
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      const res = await fetch("/api/summarize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed, format, length }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Unable to summarize text.");
      }
      setResult(data as SummarizeResult);
      const savedText =
        format === "bullets"
          ? (data.keyPoints || []).map((p: string) => `• ${p}`).join("\n")
          : data.summary || "";
      onSaveHistory({
        mode: `Summary (${length})`,
        originalText: trimmed,
        resultText: savedText,
        summaryNote: data.readingTheme,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not summarize right now.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCopy() {
    if (!outputText) return;
    await navigator.clipboard.writeText(outputText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-5">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#14171a] sm:text-[28px] dark:text-[#eef1ef]">
          Distill long text cleanly
        </h1>
        <p className="mt-1 text-sm text-[#5a626a] dark:text-[#98a39d]">
          Extract a crisp paragraph overview or structured key takeaways without losing nuance.
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#e0e3e6] bg-white shadow-[0_1px_3px_rgba(16,24,40,0.04)] dark:border-[#242c28] dark:bg-[#141917] dark:shadow-none">
        {/* Controls Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#eceef0] px-4 py-3 dark:border-[#242c28]">
          <div className="flex items-center gap-1 rounded-lg bg-[#eff1f3] p-0.5 dark:bg-[#1b221e]">
            {(
              [
                { id: "paragraph", label: "Paragraph" },
                { id: "bullets", label: "Key points" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFormat(opt.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                  format === opt.id
                    ? "bg-white text-[#14171a] shadow-xs dark:bg-[#28322c] dark:text-[#eef1ef]"
                    : "text-[#5a626a] hover:text-[#14171a] dark:text-[#909c95] dark:hover:text-[#eef1ef]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-[#667079] dark:text-[#8f9b94]">Length</span>
            {(["short", "medium", "detailed"] as const).map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => setLength(len)}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium capitalize transition-colors ${
                  length === len
                    ? "bg-[#eaf4ee] text-[#0f5334] font-semibold dark:bg-[#1c3226] dark:text-[#7ee2ad]"
                    : "text-[#4f565e] hover:bg-[#f3f4f6] dark:text-[#a2ada7] dark:hover:bg-[#1f2622]"
                }`}
              >
                {len}
              </button>
            ))}
          </div>
        </div>

        {/* Dual Panes */}
        <div className="grid grid-cols-1 divide-y divide-[#eceef0] lg:grid-cols-2 lg:divide-x lg:divide-y-0 dark:divide-[#242c28]">
          <section className="flex min-h-[400px] flex-col">
            <div className="flex items-center justify-between border-b border-[#f0f2f4] px-4 py-2.5 dark:border-[#202723]">
              <span className="text-xs font-semibold text-[#3c4248] dark:text-[#c7d0cb]">
                Source text
              </span>
              <button
                type="button"
                onClick={() => setSharedText(SAMPLE_PASSAGES[1].text)}
                className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#525866] hover:bg-[#f2f4f5] hover:text-[#14171a] dark:text-[#98a39d] dark:hover:bg-[#202723] dark:hover:text-[#eef1ef]"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Try sample</span>
              </button>
            </div>

            <textarea
              value={sharedText}
              onChange={(e) => setSharedText(e.target.value)}
              placeholder="Paste the document, email thread, or essay you want to summarize…"
              className="min-h-[300px] flex-1 resize-none bg-transparent px-5 py-4 text-[15px] leading-[1.7] text-[#14171a] placeholder:text-[#939ba3] focus:outline-none dark:text-[#eef1ef] dark:placeholder:text-[#5d6862]"
            />

            <div className="flex items-center justify-between border-t border-[#f0f2f4] px-4 py-3 dark:border-[#202723]">
              <span className="font-mono text-xs text-[#667079] tabular-nums dark:text-[#8f9b94]">
                {inputStats.words} words
              </span>
              <button
                type="button"
                onClick={() => void handleSummarize()}
                disabled={isLoading || !sharedText.trim()}
                className="flex items-center gap-2 rounded-lg bg-[#146c43] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0f5334] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-[#2a8a59] dark:hover:bg-[#339f68]"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Summarizing…</span>
                  </>
                ) : (
                  <span>Summarize</span>
                )}
              </button>
            </div>
          </section>

          <section className="flex min-h-[400px] flex-col bg-[#fafbfb] dark:bg-[#111614]">
            <div className="flex items-center justify-between border-b border-[#f0f2f4] px-4 py-2.5 dark:border-[#202723]">
              <span className="text-xs font-semibold text-[#3c4248] dark:text-[#c7d0cb]">
                Summary output
              </span>
              {result?.readingTheme && (
                <span className="text-xs text-[#667079] dark:text-[#8f9b94]">
                  {result.readingTheme}
                </span>
              )}
            </div>

            <div className="min-h-[300px] flex-1 overflow-y-auto px-5 py-4">
              {error && (
                <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-[#f5c2c0] bg-[#fef3f2] px-3.5 py-2.5 text-xs text-[#b42318] dark:border-[#5b2a27] dark:bg-[#2a1716] dark:text-[#fda29b]">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={() => void handleSummarize()}
                    className="flex shrink-0 items-center gap-1 font-semibold hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Retry
                  </button>
                </div>
              )}

              {isLoading ? (
                <div className="space-y-3 pt-1">
                  <div className="h-4 w-[90%] animate-pulse rounded bg-[#e8ebee] dark:bg-[#222a26]" />
                  <div className="h-4 w-[95%] animate-pulse rounded bg-[#e8ebee] dark:bg-[#222a26]" />
                  <div className="h-4 w-[70%] animate-pulse rounded bg-[#e8ebee] dark:bg-[#222a26]" />
                </div>
              ) : !result ? (
                <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center">
                  <p className="font-display text-base font-medium text-[#3c4248] dark:text-[#b8c4bd]">
                    Your summary appears here
                  </p>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-[#6b737c] dark:text-[#86928b]">
                    Switch between paragraph view and bullet takeaways anytime after generating.
                  </p>
                </div>
              ) : format === "bullets" ? (
                <ul className="space-y-2.5 pl-4 text-[15px] leading-[1.65] text-[#14171a] list-disc marker:text-[#146c43] dark:text-[#eef1ef] dark:marker:text-[#42b579]">
                  {result.keyPoints.map((point, idx) => (
                    <li key={idx}>{point}</li>
                  ))}
                </ul>
              ) : (
                <p className="whitespace-pre-wrap text-[15.5px] leading-[1.75] text-[#14171a] dark:text-[#eef1ef]">
                  {result.summary}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[#f0f2f4] px-4 py-3 dark:border-[#202723]">
              <div className="flex items-center gap-2 font-mono text-xs text-[#667079] tabular-nums dark:text-[#8f9b94]">
                <span>{outputStats.words} words</span>
                {reductionPct > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{reductionPct}% shorter</span>
                  </>
                )}
              </div>

              {outputText && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => downloadTextFile("inkalchemy-summary.txt", outputText)}
                    aria-label="Download summary"
                    className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#dfe2e5] bg-white text-[#3c4248] hover:bg-[#f3f4f6] dark:border-[#2d3631] dark:bg-[#191f1c] dark:text-[#cdd6d1] dark:hover:bg-[#232b27]"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopy()}
                    className="flex items-center gap-1.5 rounded-lg border border-[#146c43] bg-[#eaf4ee] px-3 py-1.5 text-xs font-semibold text-[#0f5334] hover:bg-[#d8ebdf] dark:border-[#2e6b4a] dark:bg-[#182e22] dark:text-[#7ee2ad] dark:hover:bg-[#1f3b2c]"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? "Copied" : "Copy"}</span>
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
