import type { CardId, Layer, LayoutNode, PartId, PartStyle, Token } from "./types.ts";

/* Info cards and the call to action are pieces that sit on a layout. Each has its own style, and none of them depends on another. */

export const PART_STYLES: { id: PartStyle; name: string }[] = [{ id: "filled", name: "Filled" }, { id: "outline", name: "Outline" }, { id: "words", name: "Only words" }];
const BOX = { x: 0.72, y: 0.58, radius: 0.5 };
const partOf = (fill?: Token): PartId | null => (fill === "accent" ? "cta" : fill?.startsWith("card:") ? (fill.slice(5) as PartId) : null);

/** Which piece a box is, or null when it's part of the layout. */
export function pieceOf(node: LayoutNode): PartId | null {
  if (node.k === "text" && node.part) return node.part;
  if (node.k === "text") { const part = partOf(node.box?.fill); return part === "cta" && node.field !== "cta" ? null : part; }
  return node.k === "col" || node.k === "row" ? (node.fill === "accent" ? null : partOf(node.fill)) : null;
}
/** The words on a piece take the color of the other words once nothing is behind them. */
const bare = (node: LayoutNode): LayoutNode => (node.k === "text" ? { ...node, color: "ink" } : node.k === "col" || node.k === "row" ? { ...node, children: node.children.map(bare) } : node);
function restyle(node: LayoutNode, styles: Partial<Record<PartId, PartStyle>>): LayoutNode {
  const part = pieceOf(node), style = part ? styles[part] : undefined;
  // A piece that starts as only words can be given a card too.
  if (style === "filled" && node.k === "text" && !node.box) return { ...node, color: part === "cta" ? "onAccent" : `on:${part as CardId}`, box: { ...BOX, fill: part === "cta" ? "accent" : `card:${part as CardId}` } };
  if (style && style !== "filled") {
    const open = bare(node);
    if (open.k === "text") return { ...open, box: style === "outline" ? { ...BOX, ...open.box, fill: undefined, line: "ink" } : undefined };
    if (open.k === "col" || open.k === "row") return style === "outline" ? { ...open, fill: undefined, line: "ink" } : { ...open, fill: undefined, line: undefined, pad: 0 };
  }
  return node.k === "col" || node.k === "row" ? { ...node, children: node.children.map((c) => restyle(c, styles)) } : node;
}
export const restyled = (layers: Layer[], styles: Partial<Record<PartId, PartStyle>> = {}): Layer[] => (Object.keys(styles).length ? layers.map((l) => (l.k === "content" ? { ...l, node: restyle(l.node, styles) } : l)) : layers);
