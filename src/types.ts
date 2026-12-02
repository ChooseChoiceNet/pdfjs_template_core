/**
 * Data model of a PDF template.
 * Positions and sizes are in mm; line widths and font sizes are in pt.
 */

export const TEMPLATE_FORMAT = 'pdfjs-template'
export const TEMPLATE_VERSION = 1

export type LineStyle = 'solid' | 'dashed' | 'dotted' | 'double' | 'none'

export interface LineDef {
  /** Width (pt) */
  width: number
  style: LineStyle
  /** #rrggbb */
  color: string
}

/**
 * gothic = Gothic (sans-serif) / mincho = Mincho (serif) — the bundled fonts.
 * Any other string is a system font family name (e.g. "Hiragino Sans" / "Meiryo" / "Arial").
 */
export type FontFamily = 'gothic' | 'mincho' | (string & {})

export interface FontDef {
  /** Font size (pt) */
  size?: number
  family?: FontFamily
  bold?: boolean
  italic?: boolean
  /** Strikethrough */
  strike?: boolean
  underline?: boolean
  color?: string
}

export type HAlign = 'left' | 'center' | 'right'
export type VAlign = 'top' | 'middle' | 'bottom'

export interface BoxStyle {
  font?: FontDef
  /** Background color (undefined = transparent) */
  bg?: string
  align?: HAlign
  vAlign?: VAlign
  /** Border (same on all four sides). In table cells it overrides the table borders */
  border?: LineDef
  /**
   * Table cells: the line on one side (style `none` = no line). Takes precedence over `border` and the table's
   * outer / inner borders. Where two cells meet, a side that is not set gives way to the other; when both are set, the heavier line is drawn
   */
  borderTop?: LineDef
  borderRight?: LineDef
  borderBottom?: LineDef
  borderLeft?: LineDef
  /** Inner padding (mm) */
  padding?: number
}

export type PartType = 'label' | 'datetime' | 'title' | 'address' | 'phone' | 'recipient' | 'table' | 'line' | 'image' | 'shape'

interface PartBase {
  id: string
  type: PartType
  /** Position from the top-left of the section (mm) */
  x: number
  y: number
  w: number
  h: number
  style: BoxStyle
  /* Stacking order is the order of the section's `parts` array (later parts are drawn on top) */
}

/** Every text can embed variables with `{{name}}` / `{{name|format}}` */
export interface LabelPart extends PartBase {
  type: 'label'
  text: string
}

export interface TitlePart extends PartBase {
  type: 'title'
  text: string
}

export interface DateTimePart extends PartBase {
  type: 'datetime'
  /** Variable that receives the value. Empty = the current date/time at output */
  variable: string
  /** yyyy MM dd HH mm ss / ddd (weekday) / gg (Japanese era) ee (era year), etc. */
  format: string
  prefix: string
}

export interface AddressPart extends PartBase {
  type: 'address'
  postal: string
  /** May contain line breaks */
  address: string
  postalMark: boolean
}

export interface PhonePart extends PartBase {
  type: 'phone'
  tel: string
  fax: string
  telLabel: string
  faxLabel: string
  layout: 'inline' | 'stack'
}

export interface RecipientPart extends PartBase {
  type: 'recipient'
  company: string
  department: string
  name: string
  /** Honorific such as 様 / 御中 / 殿 */
  honorific: string
}

/** Connection point on the target part (top-left, top, top-right, right, bottom-right, bottom, bottom-left, left, center) */
export type LineAnchor = 'tl' | 't' | 'tr' | 'r' | 'br' | 'b' | 'bl' | 'l' | 'c'

/** Shape of a line end */
export type ArrowHead = 'none' | 'arrow' | 'open' | 'circle' | 'square' | 'diamond'

export interface LineEnd {
  /** Position from the top-left of the section (mm) */
  x: number
  y: number
  arrow?: ArrowHead
  /** Attached to another part (in the same section). The end follows when the target moves */
  attach?: { partId: string; anchor: LineAnchor }
}

/**
 * Line. `start` / `end` are the source of truth; x / y / w / h is the bounding box of both ends (computed).
 * The legacy format (`direction` only) is converted to start / end when loaded.
 */
export interface LinePart extends PartBase {
  type: 'line'
  start: LineEnd
  end: LineEnd
  line: LineDef
  /** @deprecated legacy format */
  direction?: 'horizontal' | 'vertical' | 'diagonal' | 'diagonal2'
}

/** Image. Only PNG / JPEG can be embedded in a PDF (the designer converts BMP / SVG to PNG when saving) */
export interface ImagePart extends PartBase {
  type: 'image'
  /** Data URL (data:image/png;base64,… / data:image/jpeg;base64,…). Empty = use only the variable's value */
  src: string
  /** Original file name (for display) */
  fileName?: string
  /** Variable that receives the value (a PNG / JPEG data URL). Takes precedence over `src` when set */
  variable: string
  /** contain = fit while keeping the aspect ratio / stretch = fill the box */
  fit: 'contain' | 'stretch'
}

export type ShapeKind =
  | 'rect'
  | 'roundRect'
  | 'ellipse'
  | 'triangle'
  | 'rightTriangle'
  | 'diamond'
  | 'parallelogram'
  | 'trapezoid'
  | 'pentagon'
  | 'hexagon'
  | 'octagon'
  | 'star'
  | 'cross'
  | 'arrowRight'
  | 'arrowLeft'
  | 'arrowUp'
  | 'arrowDown'
  | 'chevron'
  | 'balloon'

/** Shape (may contain text) */
export interface ShapePart extends PartBase {
  type: 'shape'
  shape: ShapeKind
  /** Fill color (undefined = transparent) */
  fill?: string
  stroke: LineDef
  /** Corner radius (mm; roundRect / balloon) */
  radius?: number
  text: string
}

/** Image or shape drawn in a table cell (the text is drawn on top of it) */
export interface CellGraphic {
  kind: 'image' | 'shape'
  /** Image: PNG / JPEG data URL */
  src?: string
  /** Image: variable to read. Data columns can also use a row field name (looked up in the row first, then globally) */
  variable?: string
  fit?: 'contain' | 'stretch'
  /** Shape */
  shape?: ShapeKind
  fill?: string
  stroke?: LineDef
  radius?: number
  /** Inner padding of the cell (mm) */
  inset?: number
  /** fill (default) = the whole cell inside `inset` / box = a `w` × `h` box placed by `align` / `vAlign` / `dx` / `dy` */
  place?: 'fill' | 'box'
  /** box: width / height (mm; limited to the cell inside `inset`) */
  w?: number
  h?: number
  /** box: horizontal / vertical position inside the cell (default center / middle) */
  align?: HAlign
  vAlign?: VAlign
  /** box: offset from that position (mm, right / down are positive) */
  dx?: number
  dy?: number
  /**
   * box: where the cell's text goes. over (default) = on top of the graphic (the whole cell) /
   * top / bottom / left / right = the free space on that side of the graphic
   */
  textPos?: CellTextPos
  /** box: gap between the graphic and the text (mm, default 1) */
  gap?: number
}

export type CellTextPos = 'over' | 'top' | 'bottom' | 'left' | 'right'

export interface TableCell {
  text: string
  graphic?: CellGraphic
  /** Span along the field axis (columns in a horizontal table) */
  colSpan?: number
  /** Span along the header / footer line axis */
  rowSpan?: number
  style?: BoxStyle
}

/** One header / footer line (one column in a vertical table) */
export interface TableLine {
  /** Height (width in a vertical table), mm */
  size: number
  cells: TableCell[]
}

/** A table field (a column in a horizontal table, a row in a vertical table) */
export interface TableColumn {
  id: string
  /** Width (height in a vertical table), mm */
  size: number
  /** Field name read from each data row */
  field: string
  /** Number / date format (e.g. #,##0 / ¥#,##0 / yyyy/MM/dd) */
  format?: string
  /** Text template of the data cell (empty = the field value) */
  text?: string
  /** Style of the data cells */
  style?: BoxStyle
  /** Image or shape drawn in the data cells */
  graphic?: CellGraphic
}

export interface TablePart extends PartBase {
  type: 'table'
  /** horizontal = headings on top (data grows downward) / vertical = headings on the left (data grows to the right) */
  direction: 'horizontal' | 'vertical'
  /** Variable that receives the data (an array) */
  dataVar: string
  columns: TableColumn[]
  header: TableLine[]
  footer: TableLine[]
  /** Height of a data row (width of a data column in a vertical table), mm */
  rowSize: number
  /** Minimum number of rows (padded with empty rows when there is less data) */
  minRows: number
  /** Repeat the header on each new page */
  repeatHeader: boolean
  outerBorder: LineDef
  innerBorder: LineDef
  headerStyle: BoxStyle
  bodyStyle: BoxStyle
  footerStyle: BoxStyle
  /** Background color of even rows (stripes) */
  stripe?: string
}

export type Part =
  | LabelPart
  | TitlePart
  | DateTimePart
  | AddressPart
  | PhonePart
  | RecipientPart
  | TablePart
  | LinePart
  | ImagePart
  | ShapePart

export type SectionKind = 'header' | 'content' | 'footer'

export interface Section {
  id: string
  kind: SectionKind
  /** Height (mm). In content sections, parts below a growing table are pushed down */
  height: number
  parts: Part[]
  /** Content only: start a new page before this section */
  pageBreakBefore?: boolean
}

/**
 * An existing PDF (e.g. a pre-printed form) drawn under the parts of every page.
 * Rendered with pdf-lib's embedPdf here and with FPDI in the PHP renderer (tcpdf-template).
 */
export interface PageBackground {
  /** The PDF as a data URL (data:application/pdf;base64,…). Empty = use `fileName` (PHP: looked up next to the template) */
  src?: string
  /** Original file name (for display) */
  fileName?: string
  /** Page of the background PDF used for the first output page (1-based, default 1) */
  page?: number
  /** all = every page uses `page` / first = only the first output page / sequence = output page n uses page + n − 1 (the last page repeats) */
  apply?: 'all' | 'first' | 'sequence'
}

export type PageSizeName = 'A3' | 'A4' | 'A5' | 'B4' | 'B5' | 'Letter' | 'Legal' | 'custom'

export interface PageSettings {
  size: PageSizeName
  orientation: 'portrait' | 'landscape'
  /** Width / height when size = custom (mm) */
  width: number
  height: number
  margin: { top: number; right: number; bottom: number; left: number }
  /** Pages that show the header */
  headerOn: 'all' | 'first' | 'notFirst' | 'none'
  /** Pages that show the footer */
  footerOn: 'all' | 'last' | 'notLast' | 'none'
  /** Background PDF */
  background?: PageBackground
}

export interface TemplateDesign {
  format: typeof TEMPLATE_FORMAT
  version: number
  name: string
  page: PageSettings
  /** Default style for the whole template */
  defaults: { font: FontDef }
  sections: Section[]
  /** Variable definitions and values. Variables detected from the parts are synchronized here */
  variables: VariableDef[]
  /** Dummy data for previews */
  dummy: Record<string, unknown>
  /** PDF output settings */
  output?: OutputSettings
}

export type PdfVersion = '1.3' | '1.4' | '1.5' | '1.6' | '1.7' | '2.0'

export interface OutputSettings {
  /** PDF version (default 1.7). 1.4 and below do not use object streams */
  pdfVersion?: PdfVersion
  /** Whether to embed each font family (default true). Keys are FontFamily values */
  embedFonts?: Record<string, boolean>
}

export type VariableType = 'string' | 'number' | 'date' | 'image' | 'array'

export interface VariableDef {
  name: string
  type: VariableType
  /** Display name / description */
  label?: string
  /** Field names of an array (table data) */
  fields?: string[]
  /** Value used for PDF output (when unset, the dummy value is NOT used; the value is empty) */
  value?: unknown
}

export type FontBytes = ArrayBuffer | Uint8Array

/** Keys of the bundled fonts */
export type BuiltinFontKey = 'gothic' | 'gothicBold' | 'mincho' | 'minchoBold'

/** Fonts used for output (TrueType / OpenType bytes; for a TTC the first face is used) */
export interface FontSet {
  gothic?: FontBytes
  gothicBold?: FontBytes
  mincho?: FontBytes
  minchoBold?: FontBytes
  /** Fonts by family name, such as system fonts */
  custom?: Record<string, { regular?: FontBytes; bold?: FontBytes }>
}

export interface RenderOptions {
  fonts?: FontSet
  /** Date/time used by date parts whose variable is empty (default: now) */
  now?: Date
  /** Subset the fonts (default false; pdf-lib's subsetting can drop glyphs) */
  subsetFonts?: boolean
  /** PDF title (default: the template name) */
  title?: string
  /** PDF version (default: the template's output.pdfVersion → 1.7) */
  pdfVersion?: PdfVersion
  /** Whether to embed fonts, per family (overrides the template's output.embedFonts) */
  embedFonts?: Record<string, boolean>
}
