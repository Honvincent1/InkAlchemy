import { useMemo, useState } from "react";
import { ArrowUpRight, Check, Copy, Search, Trash2 } from "lucide-react";
import type { HistoryItem } from "../types";
import { getTextStats } from "../utils/text";

interface HistoryViewProps {
  items: HistoryItem[];
  onRestore: (item: HistoryItem) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
}

function formatTimestamp(ts: number): string {
  const date = new Date(ts);
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function HistoryView({ items, onRestore, onDelete, onClearAll }: HistoryViewProps) {
  const [query, setQuery] = useState("");
  const [filterKind, setFilterKind] = useState<"all" | "paraphrase" | "book" | "compare" | "summarize">(
    "all"
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (filterKind !== "all" && item.kind !== filterKind) return false;
      if (!q) return true;
      return (
        item.originalText.toLowerCase().includes(q) ||
        item.resultText.toLowerCase().includes(q) ||
        item.mode.toLowerCase().includes(q)
      );
    });
  }, [items, query, filterKind]);

  async function handleCopy(id: string, text: string) {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
  }

  return (
    <div className="mx-auto max-w-[1160px] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#14171a] sm:text-[28px] dark:text-[#eef1ef]">
            Saved history
          </h1>
          <p className="mt-1 text-sm text-[#5a626a] dark:text-[#98a39d]">
            Recent rewrites stored locally in this browser.
          </p>
        </div>
        {items.length > 0 && (
          <button
            type="button"
            onClick={onClearAll}
            className="self-start rounded-lg border border-[#dfe2e5] bg-white px-3 py-1.5 text-xs font-medium text-[#525866] transition-colors hover:border-[#f0c7c4] hover:bg-[#fef2f2] hover:text-[#b42318] sm:self-auto dark:border-[#2c3430] dark:bg-[#191f1c] dark:text-[#a2ada7] dark:hover:border-[#5b2a27] dark:hover:bg-[#2a1716] dark:hover:text-[#fda29b]"
          >
            Clear history
          </button>
        )}
      </div>

      {items.length > 0 && (
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative max-w-sm flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7c858e]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search past rewrites or modes…"
              className="w-full rounded-lg border border-[#dfe2e5] bg-white py-2 pl-9 pr-3 text-xs text-[#14171a] placeholder:text-[#868e96] focus:border-[#146c43] focus:outline-none dark:border-[#2c3430] dark:bg-[#141917] dark:text-[#eef1ef] dark:placeholder:text-[#68736d] dark:focus:border-[#42b579]"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-[#eff1f3] p-0.5 dark:bg-[#191f1c]">
            {(
              [
                { id: "all", label: "All" },
                { id: "paraphrase", label: "Paraphrase" },
                { id: "book", label: "Book" },
                { id: "compare", label: "Compare" },
                { id: "summarize", label: "Summary" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterKind(tab.id)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  filterKind === tab.id
                    ? "bg-white text-[#14171a] shadow-xs dark:bg-[#28322c] dark:text-[#eef1ef]"
                    : "text-[#5a626a] hover:text-[#14171a] dark:text-[#909c95] dark:hover:text-[#eef1ef]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-2xl border border-[#e0e3e6] bg-white px-6 py-16 text-center dark:border-[#242c28] dark:bg-[#141917]">
          <p className="font-display text-base font-medium text-[#14171a] dark:text-[#eef1ef]">
            No saved rewrites yet
          </p>
          <p className="mt-1.5 text-xs text-[#667079] dark:text-[#8f9b94]">
            Completed paraphrases, multi-tone comparisons, and summaries will appear here automatically.
          </p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#e0e3e6] bg-white px-6 py-12 text-center dark:border-[#242c28] dark:bg-[#141917]">
          <p className="text-sm text-[#5a626a] dark:text-[#98a39d]">
            No entries match your current filter.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-[#eceef0] overflow-hidden rounded-2xl border border-[#e0e3e6] bg-white dark:divide-[#222a26] dark:border-[#242c28] dark:bg-[#141917]">
          {filtered.map((item) => {
            const words = getTextStats(item.resultText).words;
            const isCopied = copiedId === item.id;
            return (
              <article key={item.id} className="p-5 transition-colors hover:bg-[#fafbfb] dark:hover:bg-[#171d1a]">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#667079] dark:text-[#8f9b94]">
                    <span className="font-semibold text-[#14171a] dark:text-[#eef1ef]">
                      {item.mode}
                    </span>
                    {item.wordLevel && item.wordLevel !== "Any" && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{item.wordLevel}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{words} words</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatTimestamp(item.createdAt)}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRestore(item)}
                      className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-[#0f5334] transition-colors hover:bg-[#eaf4ee] dark:text-[#7ee2ad] dark:hover:bg-[#1c3226]"
                    >
                      <span>Restore</span>
                      <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCopy(item.id, item.resultText)}
                      aria-label="Copy saved rewrite"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-[#5a626a] hover:bg-[#eceef0] hover:text-[#14171a] dark:text-[#98a39d] dark:hover:bg-[#232b27] dark:hover:text-[#eef1ef]"
                    >
                      {isCopied ? (
                        <Check className="h-3.5 w-3.5 text-[#146c43] dark:text-[#42b579]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(item.id)}
                      aria-label="Delete history entry"
                      className="flex h-7 w-7 items-center justify-center rounded-md text-[#5a626a] hover:bg-[#fef2f2] hover:text-[#b42318] dark:text-[#98a39d] dark:hover:bg-[#2a1716] dark:hover:text-[#fda29b]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div>
                    <p className="mb-1 text-[11px] font-medium text-[#757e86] dark:text-[#7e8a84]">
                      Original
                    </p>
                    <p className="line-clamp-3 text-[13.5px] leading-relaxed text-[#4f565e] dark:text-[#a8b4ad]">
                      {item.originalText}
                    </p>
                  </div>
                  <div>
                    <p className="mb-1 text-[11px] font-medium text-[#757e86] dark:text-[#7e8a84]">
                      Result
                    </p>
                    <p className="line-clamp-3 text-[13.5px] leading-relaxed text-[#14171a] dark:text-[#e5ebe7]">
                      {item.resultText}
                    </p>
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
