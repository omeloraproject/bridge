/**
 * The graphics engine's vocabulary. Everything here is plain data, so a design can be saved as JSON,
 * drawn in a browser, or drawn on a server. Nothing in src/graphics may import from the rest of Bridge.
 */

export type FormatId = "portrait" | "square" | "story" | "poster";
/** Every layout is worked out on a canvas 1080 units wide. Exports only change the scale. */
export type Format = { id: FormatId; label: string; hint: string; w: number; h: number; safe: { top: number; right: number; bottom: number; left: number }; scale: number };

/** Colors are asked for by job, never by value, so any palette works with any layout. */
export type Token = "bg" | "bg2" | "ink" | "soft" | "accent" | "onAccent" | "pop" | "tint" | "paper" | "paperInk" | "paperSoft" | "white" | "night";
export type Palette = { id: string; name: string; bg: string; bg2: string; ink: string; accent: string; onAccent: string; pop: string };

export type FontRole = "display" | "text" | "serif";
export type Align = "left" | "center" | "right";

type Flex = {
  /** Share of the leftover height (in a column) or width (in a row). */
  grow?: number;
  /** Least height for something that grows, in units. */
  min?: number;
  /** Fixed share of a row's width, 0 to 1. */
  w?: number;
  /** Only in these formats. */
  only?: FormatId[];
};
/** A colored box behind text: labels, buttons, name banners. Padding is in ems. */
export type BoxStyle = { fill?: Token; line?: Token; x?: number; y?: number; radius?: number };
export type TextNode = Flex & {
  k: "text";
  /** Which field to show. `value` is for fixed words. Blank text takes up no room. */
  field?: string;
  value?: string;
  font: FontRole;
  weight?: number;
  /** Biggest and smallest size, in units. The engine picks the biggest that fits. */
  size: [number, number];
  lines?: number;
  color?: Token;
  align?: Align;
  leading?: number;
  tracking?: number;
  box?: BoxStyle;
  tilt?: number;
  /** How *starred words* are shown. */
  mark?: "marker" | "color" | "underline";
  /** Fill the height it's given instead of using only what it needs. */
  fill?: boolean;
  valign?: "top" | "center" | "bottom";
};
/** "hill" lets the background rise into the bottom of the photo. "logo" shows the whole picture on a white tile. */
export type PhotoShape = "rect" | "rounded" | "circle" | "arch" | "sun" | "hill" | "logo";
export type PhotoNode = Flex & {
  k: "photo";
  slot: string;
  shape: PhotoShape;
  /** Height as a share of width, when it doesn't grow. */
  ratio?: number;
  tilt?: number;
  /** A white print border, with tape. */
  print?: boolean;
  /** A photo with a see-through background stands in front of a colored shape instead of being cropped. */
  stand?: boolean;
};
export type QrNode = Flex & { k: "qr"; field: string; size: number };
export type SpaceNode = Flex & { k: "space"; h?: number };
export type RuleNode = Flex & { k: "rule"; color?: Token };
export type BoxNode = Flex & {
  k: "col" | "row";
  children: LayoutNode[];
  gap?: number;
  pad?: number | [number, number, number, number];
  align?: "start" | "center" | "end";
  justify?: "start" | "center" | "end";
  fill?: Token;
  line?: Token;
  radius?: number;
  tilt?: number;
  /** Notebook lines across the box. */
  ruled?: boolean;
  tape?: boolean;
};
export type LayoutNode = TextNode | PhotoNode | QrNode | SpaceNode | RuleNode | BoxNode;

export type Layer =
  /** A photo behind everything, darkened where the words go. */
  | { k: "backdrop"; slot: string; shade: "bottom" | "top" | "both" | "all" | "none"; strength?: number }
  /** Boxes of text and photos. `area: "full"` ignores the margins. */
  | { k: "content"; area?: "safe" | "full"; node: LayoutNode };

/** Where an optional decoration may sit, as shares of the canvas. Kept to edges the words don't use. */
export type Spot = { x: number; y: number; size: number; turn?: number };

export type Layout = {
  id: string;
  name: string;
  /** Photos this layout can't do without. */
  photos?: string[];
  /** Photos it can use if there are any. */
  extras?: string[];
  /** Works only when these fields have text. */
  needs?: string[];
  formats?: FormatId[];
  /** Background and decoration IDs it looks right with. Blank means the photo covers it, so there's no choice. */
  backgrounds: string[];
  decor: string[];
  spots?: Spot[];
  layers: Layer[];
  /** Used in place of `layers` for some shapes, so a story isn't a stretched post. */
  layersBy?: Partial<Record<FormatId, Layer[]>>;
};

export type FieldSpec = { id: string; label: string; hint?: string; example: string; max: number; long?: boolean; required?: boolean; kind?: "text" | "url" | "date" };
export type PhotoSpec = { id: string; label: string; hint?: string; required?: boolean };
export type Template = {
  id: string;
  version: number;
  name: string;
  about: string;
  group: "Volunteering" | "Fundraising" | "Projects" | "People" | "Stories";
  fields: FieldSpec[];
  photos: PhotoSpec[];
  layouts: string[];
  formats: FormatId[];
  /** The word repeated in the "Echo" background. */
  echo?: string;
  /** How the date reads on the graphic, such as "Apply by {date}". */
  dateWords?: string;
  /** First words of the caption. {field} is filled in, and a line whose field is blank is left out. */
  caption: string;
  /** Club leaders may use it. */
  clubs?: boolean;
};

/** How a photo sits in its frame. Focus is 0 to 1 from the top left. */
export type PhotoUse = { asset: string; x?: number; y?: number; zoom?: number };
/** Everything needed to draw a graphic again. This is what gets saved. */
export type Design = {
  v: 1;
  template: string;
  format: FormatId;
  layout: string;
  palette: string;
  background: string;
  decor: string;
  text: Record<string, string>;
  photos: Record<string, PhotoUse>;
  /** Headline size, 0.7 to 1.2. */
  textSize?: number;
  /** The small name at the bottom. Off until the new name is ready. */
  signOff?: boolean;
};

/** What the engine needs to know about a picture before drawing it. `cutout` means a see-through background. */
export type PhotoInfo = { w: number; h: number; cutout?: boolean };
export type Measure = (text: string, font: FontRole, weight: number, tracking: number) => number;
export type Context = {
  /** Width of the text at 100 units. */
  measure: Measure;
  photos?: Record<string, PhotoInfo>;
  /** An uploaded background, by its asset ID. */
  backgrounds?: Record<string, PhotoInfo>;
  brand?: { name: string };
};

export type Seg = { text: string; x: number };
export type Op =
  | { op: "background"; id: string; echo: string }
  | { op: "decor"; id: string; x: number; y: number; size: number; turn: number; color: string }
  | { op: "rect"; x: number; y: number; w: number; h: number; r: number; fill?: string; line?: string }
  /** `reach` is how far up the bottom shade goes, as a share of the height. */
  | { op: "shade"; from: "top" | "bottom" | "all"; strength: number; reach?: number }
  | { op: "text"; y: number; w: number; size: number; font: FontRole; weight: number; tracking: number; color: string; segs: Seg[] }
  | { op: "marker"; x: number; y: number; w: number; h: number; color: string }
  | { op: "underline"; x: number; y: number; w: number; color: string; size: number }
  | { op: "shape"; shape: PhotoShape; x: number; y: number; w: number; h: number; fill: string }
  | { op: "photo"; slot: string; shape: PhotoShape; x: number; y: number; w: number; h: number; use: PhotoUse | null; stand?: boolean; empty?: string }
  | { op: "ruled"; x: number; y: number; w: number; h: number; color: string }
  | { op: "tape"; x: number; y: number; w: number; color: string; turn: number }
  | { op: "qr"; x: number; y: number; size: number; text: string }
  | { op: "group"; turn: number; cx: number; cy: number; ops: Op[] };
export type Scene = { format: Format; palette: Palette; ops: Op[]; /** Plain sentences the person can act on. */ problems: string[] };
