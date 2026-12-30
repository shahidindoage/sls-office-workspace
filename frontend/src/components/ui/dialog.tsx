import { X } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/utils";

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Small centred popup: dimmed overlay, Escape / overlay-click / ✕ to close.
 * Closing is blocked while a save is in flight is up to the caller.
 */
export function Dialog({ open, onClose, title, description, children, className }: DialogProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/45" onClick={onClose} aria-hidden="true" />
      <div
        className={cn(
          "relative flex max-h-[calc(100dvh-2rem)] w-full max-w-md flex-col overflow-hidden rounded-[16px] border border-black/10 bg-card shadow-xl",
          className,
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b border-black/10 px-5 py-4">
          <div className="min-w-0">
            <span aria-hidden="true" className="mb-2 block h-[3px] w-[32px] bg-sls-lime" />
            <h2 className="text-xl font-semibold leading-tight">{title}</h2>
            {description ? <p className="mt-1 text-[13px] text-muted-foreground">{description}</p> : null}
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={onClose}
            className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-sls-lime/20 hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="no-scrollbar overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>
  );
}