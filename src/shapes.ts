/**
 * SVG paths of shapes (origin at the top-left, y grows downward).
 * The same paths are used by the designer (<path d>) and by PDF output (pdf-lib's drawSvgPath).
 */
import type { ArrowHead, ShapeKind } from './types'

export const SHAPE_LABELS: Record<ShapeKind, string> = {
  rect: '四角形',
  roundRect: '角丸四角形',
  ellipse: '楕円・円',
  triangle: '三角形',
  rightTriangle: '直角三角形',
  diamond: 'ひし形',
  parallelogram: '平行四辺形',
  trapezoid: '台形',
  pentagon: '五角形',
  hexagon: '六角形',
  octagon: '八角形',
  star: '星',
  cross: '十字',
  arrowRight: '矢印（右）',
  arrowLeft: '矢印（左）',
  arrowUp: '矢印（上）',
  arrowDown: '矢印（下）',
  chevron: 'シェブロン',
  balloon: '吹き出し',
}

export const SHAPE_LABELS_EN: Record<ShapeKind, string> = {
  rect: 'Rectangle',
  roundRect: 'Rounded rectangle',
  ellipse: 'Ellipse / circle',
  triangle: 'Triangle',
  rightTriangle: 'Right triangle',
  diamond: 'Diamond',
  parallelogram: 'Parallelogram',
  trapezoid: 'Trapezoid',
  pentagon: 'Pentagon',
  hexagon: 'Hexagon',
  octagon: 'Octagon',
  star: 'Star',
  cross: 'Cross',
  arrowRight: 'Arrow (right)',
  arrowLeft: 'Arrow (left)',
  arrowUp: 'Arrow (up)',
  arrowDown: 'Arrow (down)',
  chevron: 'Chevron',
  balloon: 'Speech balloon',
}

const f = (n: number) => (Math.round(n * 100) / 100).toString()

function poly(pts: [number, number][]): string {
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x)} ${f(y)}`).join(' ') + ' Z'
}

/** Regular n-gon inscribed in the bounding box (vertex at the top) */
function regular(n: number, w: number, h: number, inner?: number): [number, number][] {
  const pts: [number, number][] = []
  const steps = inner ? n * 2 : n
  for (let i = 0; i < steps; i++) {
    const r = inner && i % 2 ? inner : 1
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / steps
    pts.push([w / 2 + (Math.cos(a) * r * w) / 2, h / 2 + (Math.sin(a) * r * h) / 2])
  }
  return pts
}

function roundRect(w: number, h: number, r: number, tail = 0): string {
  r = Math.max(0, Math.min(r, w / 2, (h - tail) / 2))
  const b = h - tail
  const tailPart = tail ? ` L${f(w * 0.35)} ${f(b)} L${f(w * 0.2)} ${f(h)} L${f(w * 0.2)} ${f(b)}` : ''
  return (
    `M${f(r)} 0 L${f(w - r)} 0 Q${f(w)} 0 ${f(w)} ${f(r)} L${f(w)} ${f(b - r)} Q${f(w)} ${f(b)} ${f(w - r)} ${f(b)}` +
    tailPart +
    ` L${f(r)} ${f(b)} Q0 ${f(b)} 0 ${f(b - r)} L0 ${f(r)} Q0 0 ${f(r)} 0 Z`
  )
}

/** Path of a shape that fits a w × h box. r = corner radius (same unit) */
export function shapePath(kind: ShapeKind, w: number, h: number, r = 0): string {
  switch (kind) {
    case 'rect':
      return poly([[0, 0], [w, 0], [w, h], [0, h]])
    case 'roundRect':
      return roundRect(w, h, r || Math.min(w, h) * 0.15)
    case 'ellipse': {
      // Approximate the ellipse with four Bézier curves
      const k = 0.5522847498
      const rx = w / 2
      const ry = h / 2
      return (
        `M0 ${f(ry)} C0 ${f(ry - ry * k)} ${f(rx - rx * k)} 0 ${f(rx)} 0 ` +
        `C${f(rx + rx * k)} 0 ${f(w)} ${f(ry - ry * k)} ${f(w)} ${f(ry)} ` +
        `C${f(w)} ${f(ry + ry * k)} ${f(rx + rx * k)} ${f(h)} ${f(rx)} ${f(h)} ` +
        `C${f(rx - rx * k)} ${f(h)} 0 ${f(ry + ry * k)} 0 ${f(ry)} Z`
      )
    }
    case 'triangle':
      return poly([[w / 2, 0], [w, h], [0, h]])
    case 'rightTriangle':
      return poly([[0, 0], [w, h], [0, h]])
    case 'diamond':
      return poly([[w / 2, 0], [w, h / 2], [w / 2, h], [0, h / 2]])
    case 'parallelogram':
      return poly([[w * 0.25, 0], [w, 0], [w * 0.75, h], [0, h]])
    case 'trapezoid':
      return poly([[w * 0.2, 0], [w * 0.8, 0], [w, h], [0, h]])
    case 'pentagon':
      return poly(regular(5, w, h))
    case 'hexagon':
      return poly([[w * 0.25, 0], [w * 0.75, 0], [w, h / 2], [w * 0.75, h], [w * 0.25, h], [0, h / 2]])
    case 'octagon': {
      const a = w * 0.29
      const b = h * 0.29
      return poly([[a, 0], [w - a, 0], [w, b], [w, h - b], [w - a, h], [a, h], [0, h - b], [0, b]])
    }
    case 'star':
      return poly(regular(5, w, h, 0.42))
    case 'cross': {
      const a = w / 3
      const b = h / 3
      return poly([[a, 0], [w - a, 0], [w - a, b], [w, b], [w, h - b], [w - a, h - b], [w - a, h], [a, h], [a, h - b], [0, h - b], [0, b], [a, b]])
    }
    case 'arrowRight': {
      const head = Math.min(w * 0.45, h)
      return poly([[0, h * 0.3], [w - head, h * 0.3], [w - head, 0], [w, h / 2], [w - head, h], [w - head, h * 0.7], [0, h * 0.7]])
    }
    case 'arrowLeft': {
      const head = Math.min(w * 0.45, h)
      return poly([[w, h * 0.3], [head, h * 0.3], [head, 0], [0, h / 2], [head, h], [head, h * 0.7], [w, h * 0.7]])
    }
    case 'arrowUp': {
      const head = Math.min(h * 0.45, w)
      return poly([[w * 0.3, h], [w * 0.3, head], [0, head], [w / 2, 0], [w, head], [w * 0.7, head], [w * 0.7, h]])
    }
    case 'arrowDown': {
      const head = Math.min(h * 0.45, w)
      return poly([[w * 0.3, 0], [w * 0.3, h - head], [0, h - head], [w / 2, h], [w, h - head], [w * 0.7, h - head], [w * 0.7, 0]])
    }
    case 'chevron': {
      const d = Math.min(w * 0.35, h / 2)
      return poly([[0, 0], [w - d, 0], [w, h / 2], [w - d, h], [0, h], [d, h / 2]])
    }
    case 'balloon':
      return roundRect(w, h, r || Math.min(w, h) * 0.15, h * 0.22)
  }
}

/** Area inside the shape where text is placed (as ratios of the box) */
export function shapeTextBox(kind: ShapeKind, w: number, h: number): { x: number; y: number; w: number; h: number } {
  switch (kind) {
    case 'triangle':
      return { x: w * 0.25, y: h * 0.4, w: w * 0.5, h: h * 0.55 }
    case 'balloon':
      return { x: 0, y: 0, w, h: h * 0.78 }
    case 'diamond':
    case 'ellipse':
    case 'star':
      return { x: w * 0.15, y: h * 0.15, w: w * 0.7, h: h * 0.7 }
    default:
      return { x: 0, y: 0, w, h }
  }
}

/* ---------- Line ends (arrowheads, etc.) ---------- */

const f2 = (v: number) => Math.round(v * 100) / 100

/**
 * Return the shape of a line end as an SVG path (same unit as the line, y grows downward).
 * tip = the end point, from = the other end, width = line width, unit = length of 1pt in the caller's unit.
 * cut = shorten the line by this much so that it does not stick out of the arrow tip.
 */
export function arrowHead(
  kind: ArrowHead | undefined,
  tip: { x: number; y: number },
  from: { x: number; y: number },
  width: number,
  unit = 1,
): { d: string; filled: boolean; cut: number } | null {
  if (!kind || kind === 'none') return null
  const len = Math.hypot(tip.x - from.x, tip.y - from.y)
  if (len < 1e-6) return null
  const ux = (tip.x - from.x) / len
  const uy = (tip.y - from.y) / len
  const nx = -uy
  const ny = ux
  const L = (4 + (width / unit) * 3.5) * unit
  const W = L * 0.42
  const P = (along: number, side: number) => `${f2(tip.x - ux * along + nx * side)} ${f2(tip.y - uy * along + ny * side)}`
  switch (kind) {
    case 'arrow':
      return { d: `M ${P(0, 0)} L ${P(L, W)} L ${P(L, -W)} Z`, filled: true, cut: Math.min(L * 0.9, len) }
    case 'open':
      return { d: `M ${P(L, W)} L ${P(0, 0)} L ${P(L, -W)}`, filled: false, cut: width / 2 }
    case 'diamond':
      return { d: `M ${P(-L * 0.5, 0)} L ${P(0, W)} L ${P(L * 0.5, 0)} L ${P(0, -W)} Z`, filled: true, cut: 0 }
    case 'square': {
      const h = W * 0.8
      return { d: `M ${P(-h, h)} L ${P(h, h)} L ${P(h, -h)} L ${P(-h, -h)} Z`, filled: true, cut: 0 }
    }
    case 'circle': {
      const r = W * 0.8
      const k = r * 0.5523
      const cx = tip.x
      const cy = tip.y
      return {
        d: `M ${f2(cx - r)} ${f2(cy)} C ${f2(cx - r)} ${f2(cy - k)} ${f2(cx - k)} ${f2(cy - r)} ${f2(cx)} ${f2(cy - r)} C ${f2(cx + k)} ${f2(cy - r)} ${f2(cx + r)} ${f2(cy - k)} ${f2(cx + r)} ${f2(cy)} C ${f2(cx + r)} ${f2(cy + k)} ${f2(cx + k)} ${f2(cy + r)} ${f2(cx)} ${f2(cy + r)} C ${f2(cx - k)} ${f2(cy + r)} ${f2(cx - r)} ${f2(cy + k)} ${f2(cx - r)} ${f2(cy)} Z`,
        filled: true,
        cut: 0,
      }
    }
  }
}
