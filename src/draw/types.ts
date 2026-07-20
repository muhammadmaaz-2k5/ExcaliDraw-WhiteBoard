export type Tool =
  | "selection"
  | "rectangle"
  | "ellipse"
  | "diamond"
  | "arrow"
  | "line"
  | "freedraw"
  | "text"
  | "eraser"
  | "pan";

export type Point = { x: number; y: number };

export type StrokeStyle = "solid" | "dashed" | "dotted";
export type FillStyle = "none" | "hachure" | "cross-hatch" | "solid";
export type StrokeWidth = 1 | 2 | 4;
export type FontFamily = "hand" | "mono" | "sans";
export type FontSize = 16 | 20 | 28 | 36;
export type TextAlign = "left" | "center" | "right";
export type Roughness = 0 | 1 | 2;
export type StrokeColor = string;
export type FillColor = string;
export type BackgroundColor = string;

export interface BaseElement {
  id: string;
  type: Exclude<Tool, "selection" | "pan" | "eraser">;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  strokeColor: StrokeColor;
  fillColor: FillColor;
  fillStyle: FillStyle;
  strokeWidth: StrokeWidth;
  strokeStyle: StrokeStyle;
  roughness: Roughness;
  opacity: number;
  seed: number;
  isDeleted: boolean;
  boundText: string | null;
}

export interface ShapeElement extends BaseElement {
  type: "rectangle" | "ellipse" | "diamond" | "line" | "arrow";
}

export interface FreedrawElement extends BaseElement {
  type: "freedraw";
  points: Point[];
}

export interface TextElement extends BaseElement {
  type: "text";
  text: string;
  fontSize: FontSize;
  fontFamily: FontFamily;
  textAlign: TextAlign;
  baseline: number;
}

export type DrawElement = ShapeElement | FreedrawElement | TextElement;

export interface AppState {
  tool: Tool;
  strokeColor: StrokeColor;
  fillColor: FillColor;
  fillStyle: FillStyle;
  strokeWidth: StrokeWidth;
  strokeStyle: StrokeStyle;
  roughness: Roughness;
  opacity: number;
  fontSize: FontSize;
  fontFamily: FontFamily;
  backgroundColor: BackgroundColor;
  scrollX: number;
  scrollY: number;
  zoom: number;
  selectedElementIds: Record<string, boolean>;
  editingTextId: string | null;
  showGrid: boolean;
  zenMode: boolean;
}

export interface PointerDownState {
  startX: number;
  startY: number;
  pointerX: number;
  pointerY: number;
  hitElement: DrawElement | null;
  hitOffset: { x: number; y: number } | null;
  resizeHandle: ResizeHandle | null;
  elementIdsInSelection: string[];
  originalElements: Map<string, DrawElement>;
  isDragging: boolean;
  isResizing: boolean;
  isPanning: boolean;
}

export type ResizeHandle =
  | "nw"
  | "n"
  | "ne"
  | "e"
  | "se"
  | "s"
  | "sw"
  | "w"
  | "start"
  | "end";

export const HANDLE_SIZE = 8;
export const HANDLE_HIT_SIZE = 12;

export const COLORS = {
  black: "#1e1e1e",
  red: "#e03131",
  green: "#2f9e44",
  blue: "#1971c2",
  yellow: "#f08c00",
  purple: "#9c36b5",
  cyan: "#0c8599",
  white: "#ffffff",
};

export const STROKE_COLORS = [
  COLORS.black,
  COLORS.red,
  COLORS.green,
  COLORS.blue,
  COLORS.yellow,
  COLORS.purple,
  COLORS.cyan,
];

export const FILL_COLORS = [
  "transparent",
  COLORS.red,
  COLORS.green,
  COLORS.blue,
  COLORS.yellow,
  COLORS.purple,
  COLORS.cyan,
];

export const BACKGROUND_COLORS = [
  "transparent",
  "#ffffff",
  "#f1f5f9",
  "#fef3c7",
  "#dbeafe",
  "#dcfce7",
];
