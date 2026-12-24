import { useEffect, useRef } from "react";
import { Lock, Loader2, X } from "lucide-react";

interface SynonymPopoverProps {
  word: string;
  rect: DOMRect;
  alternatives: string[];
  partOfSpeech?: string;
  isLoading: boolean;
  error?: string;
  onReplace: (replacement: string) => void;
  onFreeze: (word: string) => void;
  onClose: () => void;
  isFrozen: boolean;
}

export function SynonymPopover({
  word,
  rect,
  alternatives,
  partOfSpeech,
  isLoading,
  error,
  onReplace,
  onFreeze,
  onClose,
  isFrozen,
}: SynonymPopoverProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    }
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [onClose]);

  const popoverWidth = 232;
  const viewportWidth = typeof window !== "undefined" ? window.innerWidth : 1200;
  const viewportHeight = typeof window !== "undefined" ? window.innerHeight : 800;

  let left = rect.left;
  if (left + popoverWidth > viewportWidth - 16) {
    left = Math.max(16, viewportWidth - popoverWidth - 16);
  }
  const showAbove = rect.bottom + 240 > viewportHeight && rect.top > 240;
  const top = showAbove ? rect.top - 8 : rect.bottom + 8;

  return (
    <div
      ref={ref}
      style={{
        position: "fixed",
        left: `${Math.max(12, left)}px`,
        top: `${top}px`,
        transform: showAbove ? "translateY(-100%)" : "none",
        width: `${popoverWidth}px`,
      }}
      role="dialog"
      aria-label={`Synonyms for ${word}`}
      className="z-50 overflow-hidden rounded-xl border border-[#dde0e3] bg-white shadow-lg dark:border-[#2c3530] dark:bg-[#1a201d]"
    >
      <div className="flex items-center justify-between border-b border-[#eceef0] px-3 py-2 dark:border-[#28302c]">
        <div className="min-w-0">
          <p className="truncate text-xs font-semibold text-[#14171a] dark:text-[#eef1ef]">{word}</p>
          {partOfSpeech && (
            <p className="text-[11px] text-[#667079] dark:text-[#909c95]">{partOfSpeech}</p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close synonym menu"
          className="rounded-md p-1 text-[#667079] transition-colors hover:bg-[#f2f4f5] hover:text-[#14171a] dark:text-[#909c95] dark:hover:bg-[#252d29] dark:hover:text-[#eef1ef]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="max-h-56 overflow-y-auto p-1.5">
        {isLoading ? (
          <div className="flex items-center gap-2 px-2.5 py-4 text-xs text-[#667079] dark:text-[#9aa6a0]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#146c43] dark:text-[#42b579]" />
            <span>Finding contextual synonyms…</span>
          </div>
        ) : error ? (
          <p className="px-2.5 py-3 text-xs text-[#b42318] dark:text-[#f97066]">{error}</p>
        ) : alternatives.length === 0 ? (
          <p className="px-2.5 py-3 text-xs text-[#667079] dark:text-[#9aa6a0]">
            No alternate phrasing found for this word.
          </p>
        ) : (
          <div className="flex flex-col gap-0.5">
            {alternatives.map((alt) => (
              <button
                key={alt}
                type="button"
                onClick={() => onReplace(alt)}
                className="w-full rounded-lg px-2.5 py-1.5 text-left text-[13px] font-medium text-[#1e2328] transition-colors hover:bg-[#eaf4ee] hover:text-[#0f5334] dark:text-[#dfe5e2] dark:hover:bg-[#1f3328] dark:hover:text-[#7ee2ad]"
              >
                {alt}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-[#eceef0] px-2 py-1.5 dark:border-[#28302c]">
        <button
          type="button"
          onClick={() => onFreeze(word)}
          disabled={isFrozen}
          className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-[#525866] transition-colors hover:bg-[#f2f4f5] hover:text-[#14171a] disabled:opacity-50 dark:text-[#9aa6a0] dark:hover:bg-[#252d29] dark:hover:text-[#eef1ef]"
        >
          <Lock className="h-3 w-3" />
          <span>{isFrozen ? "Word frozen" : `Freeze "${word}"`}</span>
        </button>
      </div>
    </div>
  );
}
