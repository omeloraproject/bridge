"use client";
import { useEffect, useRef, useState } from "react";
import { cn } from "@omelora/sunrise";
import { FORMATS, type Design } from "@/graphics";
import { render, type Sources } from "./canvas";

/** A live drawing of a design. The same code makes the download, so this is what people get. */
export function DesignCanvas({ design, sources, label, scale = 0.5, className, onProblems }: { design: Design; sources: Sources; label: string; scale?: number; className?: string; onProblems?: (problems: string[]) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null), report = useRef(onProblems), [failed, setFailed] = useState(false);
  useEffect(() => { report.current = onProblems; });
  const key = JSON.stringify([design, design.photos && Object.values(design.photos).map((p) => sources[p.asset]?.url), scale]);
  useEffect(() => {
    let current = true;
    // Drawn off screen first, so typing quickly can't mix two versions.
    render(design, sources, scale).then(({ canvas: next, scene }) => {
      const c = canvas.current; if (!current || !c) return;
      c.width = next.width; c.height = next.height; c.getContext("2d")!.drawImage(next, 0, 0); setFailed(false); report.current?.(scene.problems);
    }).catch((e) => { console.error(e); if (current) { setFailed(true); report.current?.(["A photo didn't load. Refresh the page and try again."]); } });
    return () => { current = false; };
    // `key` holds everything that changes the drawing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const f = FORMATS[design.format];
  return <canvas ref={canvas} role="img" aria-label={failed ? `${label}. It didn't load.` : label} className={cn("block w-full bg-muted", className)} style={{ aspectRatio: `${f.w} / ${f.h}` }} />;
}
