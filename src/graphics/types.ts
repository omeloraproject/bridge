/**
 * The graphics engine's vocabulary. Everything here is plain data, so a design can be saved as JSON,
 * drawn in a browser, or drawn on a server. Nothing in src/graphics may import from the rest of Bridge.
 */

export type FormatId = "portrait" | "square" | "story" | "poster";
/** Every layout is worked out on a canvas 1080 units wide. Exports only change the scale. */
export type Format = { id: FormatId; label: string; hint: string; w: number; h: number; safe: { top: number; right: number; bottom: number; left: number }; /** Size of the large file. */ scale: number; /** Size of the file for posting, when it isn't 1080 wide. */ post?: number };

/** Colors are asked for by job, never by value, so any palette works with any layout. */
export type Token = "bg" | "bg2" | "ink" | "soft" | "accent" | "onAccent" | "pop" | "tint" | "paper" | "paperInk" | "paperSoft" | "white" | "night" | "mark" | CardToken;
/** The colored cards on a graphic. Each can have its own color. */
export type CardId = "body" | "when" | "name" | "role";
/** The pieces people can style one at a time: each info card, and the call to action. */
export type PartId = CardId | "cta";
export type PartStyle = "filled" | "outline" | "words";
/** A card's color, and the color of the words on it. */
export type CardToken = `card:${CardId}` | `on:${CardId}`;
export type Palette = { id: string; name: string; bg: string; bg2: string; ink: string; accent: string; onAccent: string; pop: string; /** The light and the shadow of the background color. */ glow: string; deep: string; cards: Record<CardId, string>; /** The words are close enough in brightness to the background that small ones must be heavier. */ bold?: boolean };

/** `display` is Sora, `caps` is heavy Inter in capitals, and `text` is Inter. There are no others. */
export type FontRole = "display" | "caps" | "text";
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
  /** The color of words with stars around them. Without one, stars are dropped. */
  mark?: Token;
  align?: Align;
  leading?: number;
  tracking?: number;
  box?: BoxStyle;
  tilt?: number;
  /** Share of the width it may use, for a deliberately narrow block. */
  wide?: number;
  /** A headline. It must end within the top part of the graphic, and shrinks until it does. */
  top?: boolean;
  /** Which piece this is, when it has no colored box to say so. */
  part?: PartId;
  /** Fill the height it's given instead of using only what it needs. */
  fill?: boolean;
  valign?: "top" | "center" | "bottom";
};
/** "arch" has a round top, and "curve" fills the bottom under one long curve. "logo" shows the whole picture on a white tile. "print" is a photo print with a white border, and "torn" is ripped out of paper. "wedge" is a slice of a circle. */
export type PhotoShape = "rect" | "rounded" | "logo" | "circle" | "print" | "torn" | "arch" | "curve" | "wedge";
/** A slice of a ring around a middle point. Angles are in radians, and `gap` is the space between it and the next one. */
export type Wedge = { cx: number; cy: number; outer: number; inner: number; from: number; to: number; gap: number };
export type PhotoNode = Flex & {
  k: "photo";
  slot: string;
  shape: PhotoShape;
  /** Height as a share of width, when it doesn't grow. */
  ratio?: number;
  tilt?: number;
  /** A cut-out here loses the frame and stands on the bottom edge of the graphic. */
  stand?: boolean;
  /** Any other photo here fills the bottom of the graphic, edge to edge, and its top fades into the background. It starts this far down or lower, as a share of the height. */
  bleed?: number;
  /** Runs edge to edge across the graphic, wherever it sits. */
  across?: boolean;
  /** A cut-out of the same photo, drawn exactly on top of it, so people rise out of its top edge. */
  pop?: string;
  /** Show all of the picture instead of filling the frame. For a picture of a call, where every face matters. */
  whole?: boolean;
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
};
export type LayoutNode = TextNode | PhotoNode | QrNode | SpaceNode | RuleNode | BoxNode;

/** How a photo is treated. `tint` uses shades of the background color, `duo` two colors, and `copy` looks photocopied. `leak` lets warm light in, `motion` blurs the edges sideways, and `riso` prints it in two inks. */
export type Tone = "color" | "film" | "mono" | "tint" | "duo" | "halftone" | "copy" | "blur" | "leak" | "motion" | "riso";
/** Left, top, width and height, as shares of the graphic. It may run past the edges. */
export type Area = [number, number, number, number];

export type Layer =
  /** A photo at an exact place. A cut-out stands on the bottom of its area, and any other photo fills it. */
  | { k: "photo"; slot: string; at: Area; shape?: PhotoShape; /** Which side a cut-out leans to. */ lean?: "left" | "right"; /** Only cut-outs, or only other photos. */ when?: "cutout" | "whole"; /** Degrees. */ tilt?: number; /** The area is measured inside the room left under the words, not the whole graphic. */ rest?: boolean; /** Fills the whole graphic, with shade behind the words. */ full?: boolean; /** The shade stays near the words, so the rest of the photo keeps its own color. */ local?: boolean; /** Only while this other photo is missing. */ without?: string; /** For a caption along the bottom: "dark" shades the photo behind it, and "none" leaves the photo alone because the words are on a card. */ caption?: "dark" | "none" }
  /** Photos fanned out around a sun on the bottom edge, in the room left under the words. Slots go from left to right, and empty ones close up. */
  | { k: "sun"; slots: string[] }
  /** Boxes of text and photos. `area: "full"` ignores the margins. */
  | { k: "content"; area?: "safe" | "full"; at?: Area; /** Words along the bottom, over the photos. */ foot?: boolean; node: LayoutNode };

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
  /** Backgrounds it looks right with. None when a photo covers everything. */
  backgrounds: string[];
  /** Photo treatments it looks right with. The first one is used until someone picks another. */
  tones?: Tone[];
  /** Looks right with centered words too, so automatic looks sometimes center it. */
  middle?: boolean;
  /** One idea and nothing extra. Automatic looks use only these. */
  simple?: boolean;
  /** The headline is a caption near the bottom, not a heading at the top. */
  caption?: boolean;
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
  /** How the date reads on the graphic, such as "Apply by {date}". */
  dateWords?: string;
  /** First words of the caption. {field} is filled in, and a line whose field is blank is left out. */
  caption: string;
  /** The words sit in the middle instead of on the left. */
  centered?: boolean;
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
  text: Record<string, string>;
  photos: Record<string, PhotoUse>;
  /** Sunrise colors for the cards. Cards without one take a color that goes with the background. */
  cards?: Partial<Record<CardId, string>>;
  /** How each card and the call to action is drawn. Filled when it isn't set. */
  styles?: Partial<Record<PartId, PartStyle>>;
  /** How the photos are colored. Without one, the layout decides. */
  tone?: Tone;
  /** The headline's font. Without one, the layout decides. */
  heading?: "display" | "caps";
  /** Words on the left or in the middle. Without one, the kind of post decides. */
  align?: "left" | "center";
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
  | { op: "background"; id: string; /** How far down a drawing should start, in units. */ symbol: number; /** Where the words end. Shapes stay below it. */ below: number; /** Where a second group of words starts near the bottom. The background goes quiet behind it. */ foot?: number }
  | { op: "rect"; x: number; y: number; w: number; h: number; r: number; fill?: string; line?: string }
  | { op: "text"; y: number; w: number; size: number; font: FontRole; weight: number; tracking: number; color: string; segs: Seg[] }
  | { op: "photo"; slot: string; shape: PhotoShape; x: number; y: number; w: number; h: number; use: PhotoUse | null; tone?: Tone; lean?: "left" | "right"; /** A cut-out standing on the bottom of its area. */ stand?: boolean; /** How much of the top fades away, in units. */ fade?: number; /** Shade behind words on a photo: down to `top`, gone by `gone`, and back from `bottom` on. */ shade?: { top: number; gone: number; bottom: number; /** How far right the words go, when the shade should stay near them. */ side?: number; /** A neutral shade under white words, whatever the color of the post. */ dark?: boolean }; /** A white cut-paper edge around a cut-out. */ rim?: boolean; /** The photo this cut-out came from, which it lines up with. It never goes higher than `top`. */ over?: { slot: string; top: number }; /** The slice, for that shape. */ wedge?: Wedge; empty?: string }
  | { op: "qr"; x: number; y: number; size: number; text: string }
  | { op: "group"; turn: number; cx: number; cy: number; ops: Op[] };
export type Scene = { format: Format; palette: Palette; ops: Op[]; /** Plain sentences the person can act on. */ problems: string[] };
