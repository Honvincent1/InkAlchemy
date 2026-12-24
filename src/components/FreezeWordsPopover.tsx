import { useEffect, useRef, useState } from "react";
import { Lock, Plus, X } from "lucide-react";

interface FreezeWordsPopoverProps {
  frozenWords: string[];
  onChange: (words: string[]) => void;
}

export function FreezeWordsPopover({ frozenWords, onChange }: FreezeWordsPopoverProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [open]);

  function addWord(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    const parts = cleaned
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const next = Array.from(new Set([...frozenWords, ...parts]));
    onChange(next);
    setDraft("");
  }

  function removeWord(target: string) {
    onChange(frozenWords.filter((w) => w !== target));
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#146c43] ${
          frozenWords.length > 0
            ? "border-[#b7dac7] bg-[#eaf4ee] text-[#0f5334] dark:border-[#2a543c] dark:bg-[#192b21] dark:text-[#7ee2ad]"
            : "border-[#dfe2e5] bg-white text-[#495057] hover:bg-[#f6f7f8] dark:border-[#2c3430] dark:bg-[#191f1c] dark:text-[#c7d0cb] dark:hover:bg-[#222a26]"
        }`}
      >
        <Lock className="h-3.5 w-3.5" />
        <span>
          Freeze{frozenWords.length > 0 ? ` (${frozenWords.length})` : ""}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-xl border border-[#dfe2e5] bg-white p-3.5 shadow-lg dark:border-[#2c3530] dark:bg-[#1a201d]">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#14171a] dark:text-[#eef1ef]">
              Freeze Words &amp; Phrases
            </h3>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close freeze words popover"
              className="rounded p-0.5 text-[#667079] hover:text-[#14171a] dark:text-[#98a39d] dark:hover:text-[#eef1ef]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <p className="mb-2.5 text-[11px] leading-relaxed text-[#5a626a] dark:text-[#98a39d]">
            Locked terms stay exact during paraphrasing. Separate multiple items with commas.
          </p>

          <form onSubmit={addWord} className="flex gap-1.5">
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="e.g. Acme Corp, Q4, API"
              className="min-w-0 flex-1 rounded-lg border border-[#d5d9dd] bg-white px-2.5 py-1.5 text-xs text-[#14171a] placeholder:text-[#868e96] focus:border-[#146c43] focus:outline-none dark:border-[#303934] dark:bg-[#131715] dark:text-[#eef1ef] dark:placeholder:text-[#6f7a74] dark:focus:border-[#42b579]"
            />
            <button
              type="submit"
              aria-label="Add frozen word"
              className="flex shrink-0 items-center justify-center rounded-lg bg-[#146c43] px-2.5 py-1.5 text-white transition-colors hover:bg-[#0f5334] dark:bg-[#2a8a59] dark:hover:bg-[#339f68]"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </form>

          {frozenWords.length > 0 && (
            <div className="mt-3 max-h-36 overflow-y-auto border-t border-[#eceef0] pt-2.5 dark:border-[#28302c]">
              <div className="flex flex-wrap gap-1.5">
                {frozenWords.map((word) => (
                  <button
                    key={word}
                    type="button"
                    onClick={() => removeWord(word)}
                    title="Click to unfreeze"
                    className="flex items-center gap-1 rounded-md border border-[#d9e5de] bg-[#f4f8f5] px-2 py-0.5 text-[11px] font-medium text-[#1b4332] transition-colors hover:border-[#f0c7c4] hover:bg-[#fef2f2] hover:text-[#b42318] dark:border-[#2e4036] dark:bg-[#16221b] dark:text-[#a8dbc0] dark:hover:border-[#5c2c29] dark:hover:bg-[#2d1a19] dark:hover:text-[#fda29b]"
                  >
                    <span>{word}</span>
                    <X className="h-2.5 w-2.5" />
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onChange([])}
                className="mt-2.5 text-[11px] font-medium text-[#667079] underline-offset-2 hover:text-[#14171a] hover:underline dark:text-[#98a39d] dark:hover:text-[#eef1ef]"
              >
                Clear all frozen terms
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
