"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@omelora/sunrise";

/** A pop-up that keeps the keyboard inside it and closes with Escape. */
export function Dialog({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = box.current; if (d && !d.open) d.showModal(); return () => d?.close(); }, []);
  return (
    <dialog ref={box} aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === box.current) onClose(); }}
      className={cn("m-auto max-h-[92dvh] w-[calc(100%-2rem)] overflow-hidden rounded-2xl border border-border bg-background p-0 text-foreground shadow-xl backdrop:bg-black/40", wide ? "max-w-4xl" : "max-w-lg")}>
      <div className="flex max-h-[92dvh] flex-col">
        <div className="flex items-center justify-between gap-4 px-6 pb-3 pt-5"><h2 className="text-xl font-semibold tracking-tight">{title}</h2><button type="button" aria-label="Close" onClick={onClose} className="-mr-2 grid h-10 w-10 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"><X className="h-5 w-5" /></button></div>
        <div className="overflow-y-auto px-6 pb-6">{children}</div>
      </div>
    </dialog>
  );
}
