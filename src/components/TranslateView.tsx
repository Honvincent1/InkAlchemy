import { useState } from "react";
import { ArrowLeftRight, Check, Copy, Loader2, RotateCcw } from "lucide-react";
import {
  REWRITE_MODES,
  TRANSLATE_LANGUAGES,
  WORD_LEVELS,
  type RewriteMode,
  type TranslateResult,
  type WordLevel,
} from "../types";
import { getTextStats } from "../utils/text";

interface TranslateViewProps {
  sharedText: string;
  setSharedText: (text: string) => void;
  wordLevel: WordLevel;
  setWordLevel: (level: WordLevel) => void;
  onSaveHistory: (entry: {
    mode: string;
    wordLevel?: WordLevel;
    originalText: string;
    resultText: string;
    summaryNote?: string;
  }) => void;
}

export function TranslateView({
  sharedText,
  setSharedText,
  wordLevel,
  setWordLevel,
  onSaveHistory,
}: TranslateViewProps) {
  const [sourceLang, setSourceLang] = useState("Auto-detect");
  const [targetLang, setTargetLang] = useState("Spanish");
  const [tone, setTone] = useState<RewriteMode>("Standard");
  const [result, setResult] = useState<TranslateResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const inputStats = getTextStats(sharedText);
  const outputStats = getTextStats(result?.translatedText ?? "");

  function handleSwapLanguages() {
    if (sourceLang === "Auto-detect") {
      if (result?.detectedLanguage && TRANSLATE_LANGUAGES.includes(result.detectedLanguage)) {
        setSourceLang(targetLang);
        setTargetLang(result.detectedLanguage);
      } else {
        setSourceLang(targetLang);
        setTargetLang("English");
      }
    } else {
      const prevSource = sourceLang;
      setSourceLang(targetLang);
      setTargetLang(prevSource);
    }
    if (result?.translatedText) {
      setSharedText(result.translatedText);
      setResult(null);
    }
  }

  async function handleTranslate() {
    const trimmed = sharedText.trim();
    if (!trimmed) {
      setError("Enter text to translate.");
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      const res = await fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed, sourceLang, targetLang, tone, wordLevel }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to translate text.");
      setResult(data as TranslateResult);
      onSaveHistory({
        mode: `Translate → ${targetLang}`,
        wordLevel,
        originalText: trimmed,
        resultText: data.translatedText || "",
        summaryNote: data.notes,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not translate right now.");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleCopy() {
    if (!result?.translatedText) return;
    await navigator.clipboard.writeText(result.translatedText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-5">
        <h1 className="font-display text-2xl font-semibold tracking-tight text-[#14171a] sm:text-[28px] dark:text-[#eef1ef]">
          Natural translator
        </h1>
        <p className="mt-1 text-sm text-[#5a626a] dark:text-[#98a39d]">
          Translate passages naturally across 20+ languages while keeping control of tone and vocabulary level.
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#e0e3e6] bg-white shadow-[0_1px_3px_rgba(16,24,40,0.04)] dark:border-[#242c28] dark:bg-[#141917] dark:shadow-none">
        {/* Language & Style Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#eceef0] px-4 py-3 dark:border-[#242c28]">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Source language"
              value={sourceLang}
              onChange={(e) => setSourceLang(e.target.value)}
              className="rounded-lg border border-[#dfe2e5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#14171a] dark:border-[#2c3430] dark:bg-[#191f1c] dark:text-[#eef1ef]"
            >
              <option value="Auto-detect">Auto-detect</option>
              {TRANSLATE_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleSwapLanguages}
              aria-label="Swap languages"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#dfe2e5] bg-white text-[#525866] hover:bg-[#f2f4f5] hover:text-[#14171a] dark:border-[#2c3430] dark:bg-[#191f1c] dark:text-[#c7d0cb]"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>

            <select
              aria-label="Target language"
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="rounded-lg border border-[#dfe2e5] bg-white px-2.5 py-1.5 text-xs font-medium text-[#14171a] dark:border-[#2c3430] dark:bg-[#191f1c] dark:text-[#eef1ef]"
            >
              {TRANSLATE_LANGUAGES.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5">
              <label htmlFor="translate-tone" className="text-xs font-medium text-[#667079] dark:text-[#8f9b94]">
                Tone
              </label>
              <select
                id="translate-tone"
                value={tone}
                onChange={(e) => setTone(e.target.value as RewriteMode)}
                className="rounded-lg border border-[#dfe2e5] bg-white px-2 py-1 text-xs font-medium text-[#14171a] dark:border-[#2c3430] dark:bg-[#191f1c] dark:text-[#eef1ef]"
              >
                {REWRITE_MODES.filter((m) => m.id !== "Custom").map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-1.5">
              <label htmlFor="translate-word-level" className="text-xs font-medium text-[#667079] dark:text-[#8f9b94]">
                Word level
              </label>
              <select
                id="translate-word-level"
                value={wordLevel}
                onChange={(e) => setWordLevel(e.target.value as WordLevel)}
                className="rounded-lg border border-[#dfe2e5] bg-white px-2 py-1 text-xs font-medium text-[#14171a] dark:border-[#2c3430] dark:bg-[#191f1c] dark:text-[#eef1ef]"
              >
                {WORD_LEVELS.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Dual Panes */}
        <div className="grid grid-cols-1 divide-y divide-[#eceef0] lg:grid-cols-2 lg:divide-x lg:divide-y-0 dark:divide-[#242c28]">
          <section className="flex min-h-[400px] flex-col">
            <textarea
              value={sharedText}
              onChange={(e) => setSharedText(e.target.value)}
              placeholder="Paste text in any language to translate naturally…"
              className="min-h-[320px] flex-1 resize-none bg-transparent px-5 py-4 text-[15.5px] leading-[1.7] text-[#14171a] placeholder:text-[#939ba3] focus:outline-none dark:text-[#eef1ef] dark:placeholder:text-[#5d6862]"
            />
            <div className="flex items-center justify-between border-t border-[#f0f2f4] px-4 py-3 dark:border-[#202723]">
              <span className="font-mono text-xs text-[#667079] tabular-nums dark:text-[#8f9b94]">
                {inputStats.words} words
                {result?.detectedLanguage && sourceLang === "Auto-detect" && (
                  <> · Detected: {result.detectedLanguage}</>
                )}
              </span>
              <button
                type="button"
                onClick={() => void handleTranslate()}
                disabled={isLoading || !sharedText.trim()}
                className="flex items-center gap-2 rounded-lg bg-[#146c43] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0f5334] disabled:opacity-50 dark:bg-[#2a8a59] dark:hover:bg-[#339f68]"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Translating…</span>
                  </>
                ) : (
                  <span>Translate</span>
                )}
              </button>
            </div>
          </section>

          <section className="flex min-h-[400px] flex-col bg-[#fafbfb] dark:bg-[#111614]">
            <div className="min-h-[320px] flex-1 overflow-y-auto px-5 py-4">
              {error && (
                <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-[#f5c2c0] bg-[#fef3f2] px-3.5 py-2.5 text-xs text-[#b42318] dark:border-[#5b2a27] dark:bg-[#2a1716] dark:text-[#fda29b]">
                  <span>{error}</span>
                  <button
                    type="button"
                    onClick={() => void handleTranslate()}
                    className="flex shrink-0 items-center gap-1 font-semibold hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Retry
                  </button>
                </div>
              )}

              {isLoading ? (
                <div className="space-y-3 pt-1">
                  <div className="h-4 w-[88%] animate-pulse rounded bg-[#e8ebee] dark:bg-[#222a26]" />
                  <div className="h-4 w-[94%] animate-pulse rounded bg-[#e8ebee] dark:bg-[#222a26]" />
                  <div className="h-4 w-[70%] animate-pulse rounded bg-[#e8ebee] dark:bg-[#222a26]" />
                </div>
              ) : !result ? (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center text-center">
                  <p className="font-display text-base font-medium text-[#3c4248] dark:text-[#b8c4bd]">
                    Translation appears here
                  </p>
                  <p className="mt-1.5 max-w-xs text-xs text-[#6b737c] dark:text-[#86928b]">
                    Choose a target language, tone, and vocabulary level above.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="whitespace-pre-wrap text-[15.5px] leading-[1.75] text-[#14171a] dark:text-[#eef1ef]">
                    {result.translatedText}
                  </p>
                  {result.notes && (
                    <p className="border-t border-[#e7eaed] pt-3 text-xs text-[#5f6871] dark:border-[#242c28] dark:text-[#919d96]">
                      {result.notes}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-[#f0f2f4] px-4 py-3 dark:border-[#202723]">
              <span className="font-mono text-xs text-[#667079] tabular-nums dark:text-[#8f9b94]">
                {outputStats.words} words
              </span>
              {result?.translatedText && (
                <button
                  type="button"
                  onClick={() => void handleCopy()}
                  className="flex items-center gap-1.5 rounded-lg border border-[#146c43] bg-[#eaf4ee] px-3 py-1.5 text-xs font-semibold text-[#0f5334] hover:bg-[#d8ebdf] dark:border-[#2e6b4a] dark:bg-[#182e22] dark:text-[#7ee2ad]"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? "Copied" : "Copy"}</span>
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
