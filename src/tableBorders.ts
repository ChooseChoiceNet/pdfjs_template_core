/**
 * Borders of table cells, edge by edge (shared by the PDF renderer and the designer).
 * Each edge between two cells is drawn once: the sides set on the cells (borderTop / …) win over the table's
 * outer / inner borders, and when both cells set the shared edge, the heavier line is used.
 */
import { layoutBand, type GridCell } from './model'
import type { BoxStyle, LineDef, TableLine } from './types'

export type CellSide = 'top' | 'right' | 'bottom' | 'left'

export const CELL_SIDE_KEYS = { top: 'borderTop', right: 'borderRight', bottom: 'borderBottom', left: 'borderLeft' } as const

/** What a cell says about one of its sides: `side` = borderTop etc., `all` = the older all-sides `border` */
export interface SideInfo {
  side?: LineDef
  all?: LineDef
}

export function cellSideInfo(s: BoxStyle | undefined, side: CellSide): SideInfo | undefined {
  if (!s) return undefined
  const v = s[CELL_SIDE_KEYS[side]]
  return v || s.border ? { side: v, all: s.border } : undefined
}

/** Visual weight of a line (no line = 0; a double line counts as heavier) */
export function lineWeight(l: LineDef | undefined): number {
  return !l || l.style === 'none' || !(l.width > 0) ? 0 : l.width * (l.style === 'double' ? 3 : 1)
}

const heavier = (a: LineDef, b: LineDef) => (lineWeight(b) > lineWeight(a) ? b : a)

/**
 * The line drawn on an edge. `a` / `b` = the cells on both sides (undefined = no cell there or nothing set),
 * `cells` = how many cells touch the edge (1 on the table's edge), `def` = the table's outer / inner border.
 */
export function resolveEdge(a: SideInfo | undefined, b: SideInfo | undefined, cells: number, def: LineDef | undefined): LineDef | undefined {
  const ea = a?.side
  const eb = b?.side
  if (ea || eb) return !ea ? eb : !eb ? ea : heavier(ea, eb)
  // Older all-sides borders: they used to be drawn by each cell, with the table's borders as well
  const cands = [a?.all, b?.all].filter((x): x is LineDef => !!x)
  if (cands.length < cells || cells === 1) {
    if (def) cands.push(def)
  }
  return cands.length ? cands.reduce(heavier) : undefined
}

export interface EdgeSegment {
  x1: number
  y1: number
  x2: number
  y2: number
  line: LineDef
}

export interface BandEdgesInput {
  lines: TableLine[]
  /** Sizes along the field axis / the line axis, in output units */
  fieldSizes: number[]
  lineSizes: number[]
  /** Style of a cell */
  style: (g: GridCell) => BoxStyle
  /** Vertical table: lines run left to right and fields top to bottom */
  transpose: boolean
  /** Line-end sides of the previous unit's last line, per field. null = this unit starts the table (or a page) */
  before: (SideInfo | undefined)[] | null
  /** This unit ends the table (or the page): its line-end edge is drawn here, as an outer edge */
  last: boolean
  inner: LineDef | undefined
  outer: LineDef | undefined
}

const sameLine = (a: LineDef, b: LineDef) => a.width === b.width && a.style === b.style && a.color === b.color

/**
 * Edges of one unit (header / one data row / footer), relative to its top-left. Its line-end edge is left to the next unit
 * unless `last`. Returns the segments and the line-end sides of its last line (pass them as `before` of the next unit).
 */
export function bandEdges(o: BandEdgesInput): { segments: EdgeSegment[]; after: (SideInfo | undefined)[] } {
  const n = o.fieldSizes.length
  const L = o.lines.length
  const own: GridCell[][] = o.lines.map(() => [])
  for (const g of layoutBand(o.lines, n)) for (let a = 0; a < g.lineSpan; a++) for (let b = 0; b < g.fieldSpan; b++) own[g.line + a][g.field + b] = g
  const styles = new Map<GridCell, BoxStyle>()
  const styleOf = (g: GridCell) => {
    let s = styles.get(g)
    if (!s) styles.set(g, (s = o.style(g)))
    return s
  }
  const [lineStart, lineEnd, fieldStart, fieldEnd]: CellSide[] = o.transpose ? ['left', 'right', 'top', 'bottom'] : ['top', 'bottom', 'left', 'right']
  const info = (g: GridCell | undefined, side: CellSide) => (g ? cellSideInfo(styleOf(g), side) : undefined)
  const acc = (sizes: number[]) => sizes.reduce<number[]>((a, v) => (a.push(a[a.length - 1] + v), a), [0])
  const fp = acc(o.fieldSizes)
  const lp = acc(o.lineSizes)

  // Segments in logical coordinates: `at` on one axis, from → to on the other; merged when they continue with the same line
  const raw: { across: boolean; at: number; from: number; to: number; line: LineDef }[] = []
  const push = (across: boolean, at: number, from: number, to: number, line: LineDef | undefined) => {
    if (!line || lineWeight(line) === 0) return
    const prev = raw[raw.length - 1]
    if (prev && prev.across === across && prev.at === at && Math.abs(prev.to - from) < 1e-6 && sameLine(prev.line, line)) prev.to = to
    else raw.push({ across, at, from, to, line })
  }
  // Edges between lines (across the fields)
  for (let l = 0; l <= L; l++) {
    if (l === L && !o.last) continue
    for (let f = 0; f < n; f++) {
      const up = l > 0 ? own[l - 1][f] : undefined
      const down = l < L ? own[l][f] : undefined
      if (up && up === down) continue
      const a = l > 0 ? info(up, lineEnd) : o.before?.[f]
      const b = l < L ? info(down, lineStart) : undefined
      const edge = (l === 0 && !o.before) || l === L
      push(true, lp[l], fp[f], fp[f + 1], resolveEdge(a, b, edge ? 1 : 2, edge ? o.outer : o.inner))
    }
  }
  // Edges between fields (along the lines)
  for (let f = 0; f <= n; f++) {
    for (let l = 0; l < L; l++) {
      const left = f > 0 ? own[l][f - 1] : undefined
      const right = f < n ? own[l][f] : undefined
      if (left && left === right) continue
      const edge = f === 0 || f === n
      push(false, fp[f], lp[l], lp[l + 1], resolveEdge(info(left, fieldEnd), info(right, fieldStart), edge ? 1 : 2, edge ? o.outer : o.inner))
    }
  }
  // Logical → physical: the line axis is y in a horizontal table (x in a vertical one)
  const pt = (linePos: number, fieldPos: number) => (o.transpose ? { x: linePos, y: fieldPos } : { x: fieldPos, y: linePos })
  const segments = raw.map((r) => {
    const a = r.across ? pt(r.at, r.from) : pt(r.from, r.at)
    const b = r.across ? pt(r.at, r.to) : pt(r.to, r.at)
    return { x1: a.x, y1: a.y, x2: b.x, y2: b.y, line: r.line }
  })
  const after = L ? Array.from({ length: n }, (_, f) => info(own[L - 1][f], lineEnd)) : o.before ?? []
  return { segments, after }
}
