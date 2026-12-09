/** Model operations: creating, validating and detecting variables in templates (UI independent) */
import { AGGREGATE, PLACEHOLDER } from './format'
import {
  TEMPLATE_FORMAT,
  TEMPLATE_VERSION,
  type ArrowHead,
  type BoxStyle,
  type CellGraphic,
  type LineAnchor,
  type LineDef,
  type LineEnd,
  type LinePart,
  type PageSettings,
  type Part,
  type PartType,
  type Section,
  type SectionKind,
  type TableCell,
  type TableLine,
  type TablePart,
  type TemplateDesign,
  type VariableDef,
} from './types'

export const MM_TO_PT = 72 / 25.4

export const PAGE_SIZES: Record<Exclude<PageSettings['size'], 'custom'>, [number, number]> = {
  A3: [297, 420],
  A4: [210, 297],
  A5: [148, 210],
  B4: [257, 364],
  B5: [182, 257],
  Letter: [215.9, 279.4],
  Legal: [215.9, 355.6],
}

/** Page width / height (mm, orientation applied) */
export function pageSizeMm(p: PageSettings): { width: number; height: number } {
  const [w, h] = p.size === 'custom' ? [p.width, p.height] : PAGE_SIZES[p.size]
  const portrait = p.size === 'custom' ? true : p.orientation === 'portrait'
  return portrait ? { width: w, height: h } : { width: h, height: w }
}

let seq = 0
export function newId(prefix = 'id'): string {
  seq = (seq + 1) % 1e6
  return `${prefix}_${Date.now().toString(36)}${seq.toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

export const line = (width = 0.5, style: LineDef['style'] = 'solid', color = '#000000'): LineDef => ({ width, style, color })

export const PART_LABELS: Record<PartType, string> = {
  label: 'ラベル',
  datetime: '日時',
  title: 'タイトル',
  address: '住所',
  phone: '電話番号',
  recipient: '宛先',
  table: '表',
  line: '線',
  image: '画像',
  shape: '図形',
}

export const PART_LABELS_EN: Record<PartType, string> = {
  label: 'Label',
  datetime: 'Date/time',
  title: 'Title',
  address: 'Address',
  phone: 'Phone',
  recipient: 'Recipient',
  table: 'Table',
  line: 'Line',
  image: 'Image',
  shape: 'Shape',
}

export const SECTION_LABELS: Record<SectionKind, string> = {
  header: 'ヘッダー',
  content: 'コンテンツ',
  footer: 'フッター',
}

export const SECTION_LABELS_EN: Record<SectionKind, string> = {
  header: 'Header',
  content: 'Content',
  footer: 'Footer',
}

/** UI locales with built-in labels */
export type Locale = 'ja' | 'en'

/** Default texts put into new parts / templates, per locale */
const DEFAULT_TEXTS = {
  ja: {
    label: 'ラベル',
    dateFormat: 'yyyy年M月d日',
    honorific: '様',
    columns: ['品名', '数量', '単価', '金額'],
    total: '合計',
    newTemplate: '新しいテンプレート',
  },
  en: {
    label: 'Label',
    dateFormat: 'yyyy/MM/dd',
    honorific: '',
    columns: ['Item', 'Qty', 'Unit price', 'Amount'],
    total: 'Total',
    newTemplate: 'New template',
  },
} as const

/** Name given to a new empty template */
export const defaultTemplateName = (locale: Locale = 'ja') => DEFAULT_TEXTS[locale].newTemplate

const cell = (text: string, style?: BoxStyle): TableCell => (style ? { text, style } : { text })

export function createTable(locale: Locale = 'ja'): TablePart {
  const L = DEFAULT_TEXTS[locale]
  const cols = [
    { field: 'name', label: L.columns[0], size: 80 },
    { field: 'qty', label: L.columns[1], size: 20, format: '#,##0', align: 'right' as const },
    { field: 'price', label: L.columns[2], size: 30, format: '#,##0', align: 'right' as const },
    { field: 'amount', label: L.columns[3], size: 30, format: '#,##0', align: 'right' as const },
  ]
  return {
    id: newId('part'),
    type: 'table',
    x: 0,
    y: 0,
    w: 160,
    h: 7 * 3,
    style: {},
    direction: 'horizontal',
    dataVar: 'items',
    columns: cols.map((c) => ({
      id: newId('col'),
      size: c.size,
      field: c.field,
      format: c.format,
      style: c.align ? { align: c.align } : undefined,
    })),
    header: [{ size: 7, cells: cols.map((c) => cell(c.label)) }],
    footer: [
      {
        size: 7,
        cells: [cell(L.total, { align: 'right' }), cell(''), cell(''), cell('{{sum:amount|#,##0}}', { align: 'right' })].map(
          (c, i) => (i === 0 ? { ...c, colSpan: 3 } : c),
        ),
      },
    ],
    rowSize: 7,
    minRows: 0,
    repeatHeader: true,
    outerBorder: line(1),
    innerBorder: line(0.5),
    headerStyle: { bg: '#EEEEEE', align: 'center', font: { bold: true } },
    bodyStyle: {},
    footerStyle: { font: { bold: true } },
  }
}

/** Create a new part with default contents; `locale` picks the language of default texts (default 'ja') */
export function createPart(type: PartType, locale: Locale = 'ja'): Part {
  const L = DEFAULT_TEXTS[locale]
  const base = { id: newId('part'), x: 0, y: 0, style: {} as BoxStyle }
  switch (type) {
    case 'label':
      return { ...base, type, w: 50, h: 7, text: L.label, style: { vAlign: 'middle' } }
    case 'title':
      return {
        ...base,
        type,
        w: 120,
        h: 12,
        text: '{{title}}',
        style: { align: 'center', vAlign: 'middle', font: { size: 20, bold: true } },
      }
    case 'datetime':
      return { ...base, type, w: 50, h: 7, variable: '', format: L.dateFormat, prefix: '', style: { align: 'right', vAlign: 'middle' } }
    case 'address':
      return { ...base, type, w: 80, h: 12, postal: '{{postalCode}}', address: '{{address}}', postalMark: true }
    case 'phone':
      return { ...base, type, w: 80, h: 6, tel: '{{tel}}', fax: '{{fax}}', telLabel: 'TEL', faxLabel: 'FAX', layout: 'inline' }
    case 'recipient':
      return {
        ...base,
        type,
        w: 90,
        h: 16,
        company: '{{company}}',
        department: '',
        name: '{{name}}',
        honorific: L.honorific,
        style: { vAlign: 'bottom', font: { size: 14, underline: true } },
      }
    case 'line':
      return createLine(0, 0, 80, 0)
    case 'table':
      return createTable(locale)
    case 'image':
      return { ...base, type, w: 40, h: 30, src: '', variable: '', fit: 'contain' }
    case 'shape':
      return {
        ...base,
        type,
        w: 40,
        h: 20,
        shape: 'roundRect',
        fill: '#F1E3F7',
        stroke: line(1, 'solid', '#7D4B9F'),
        text: '',
        style: { align: 'center', vAlign: 'middle' },
      }
  }
}

/* ---------- Lines ---------- */

export const ANCHOR_LABELS: Record<LineAnchor, string> = {
  tl: '左上',
  t: '上',
  tr: '右上',
  r: '右',
  br: '右下',
  b: '下',
  bl: '左下',
  l: '左',
  c: '中央',
}

export const ARROW_LABELS: Record<ArrowHead, string> = {
  none: 'なし',
  arrow: '矢印（塗り）',
  open: '矢印（線）',
  circle: '丸',
  square: '四角',
  diamond: 'ひし形',
}

export const ANCHOR_LABELS_EN: Record<LineAnchor, string> = {
  tl: 'top left',
  t: 'top',
  tr: 'top right',
  r: 'right',
  br: 'bottom right',
  b: 'bottom',
  bl: 'bottom left',
  l: 'left',
  c: 'center',
}

export const ARROW_LABELS_EN: Record<ArrowHead, string> = {
  none: 'None',
  arrow: 'Arrow (filled)',
  open: 'Arrow (open)',
  circle: 'Circle',
  square: 'Square',
  diamond: 'Diamond',
}

/** Bounding box of both ends */
export function lineBox(start: { x: number; y: number }, end: { x: number; y: number }) {
  const x = Math.min(start.x, end.x)
  const y = Math.min(start.y, end.y)
  return { x, y, w: Math.abs(end.x - start.x), h: Math.abs(end.y - start.y) }
}

export function createLine(x1: number, y1: number, x2: number, y2: number, ln: LineDef = line(1)): LinePart {
  const start = { x: x1, y: y1 }
  const end = { x: x2, y: y2 }
  return { id: newId('part'), type: 'line', style: {}, start, end, line: ln, ...lineBox(start, end) }
}

/** Convert a legacy line (`direction`) to start / end and update its bounding box */
export function normalizeLine(p: LinePart): LinePart {
  let { start, end } = p
  if (!start || !end) {
    const { x, y, w, h } = p
    const dir = p.direction ?? 'horizontal'
    ;[start, end] =
      dir === 'horizontal'
        ? [{ x, y: y + h / 2 }, { x: x + w, y: y + h / 2 }]
        : dir === 'vertical'
          ? [{ x: x + w / 2, y }, { x: x + w / 2, y: y + h }]
          : dir === 'diagonal'
            ? [{ x, y }, { x: x + w, y: y + h }]
            : [{ x, y: y + h }, { x: x + w, y }]
  }
  const { direction: _d, ...rest } = p
  return { ...rest, start, end, ...lineBox(start, end) }
}

/** Connection point on a part (mm) */
export function anchorPoint(p: { x: number; y: number; w: number; h: number }, a: LineAnchor): { x: number; y: number } {
  const fx = a === 'tl' || a === 'l' || a === 'bl' ? 0 : a === 'tr' || a === 'r' || a === 'br' ? 1 : 0.5
  const fy = a === 'tl' || a === 't' || a === 'tr' ? 0 : a === 'bl' || a === 'b' || a === 'br' ? 1 : 0.5
  return { x: p.x + p.w * fx, y: p.y + p.h * fy }
}

const same = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) < 1e-6 && Math.abs(a.y - b.y) < 1e-6

/** Move attached line ends to their targets and update the bounding boxes (detach when the target no longer exists) */
export function syncLines(parts: Part[]): Part[] {
  const byId = new Map(parts.map((p) => [p.id, p]))
  let changed = false
  const out = parts.map((p) => {
    if (p.type !== 'line') return p
    const fix = (e: LineEnd): LineEnd => {
      if (!e.attach) return e
      const t = byId.get(e.attach.partId)
      if (!t || t.type === 'line') {
        const { attach: _a, ...rest } = e
        return rest
      }
      const pt = anchorPoint(t, e.attach.anchor)
      return same(pt, e) ? e : { ...e, ...pt }
    }
    const start = fix(p.start)
    const end = fix(p.end)
    const box = lineBox(start, end)
    if (start === p.start && end === p.end && same(box, p) && Math.abs(box.w - p.w) < 1e-6 && Math.abs(box.h - p.h) < 1e-6) return p
    changed = true
    return { ...p, start, end, ...box }
  })
  return changed ? out : parts
}

/** Move a part (for lines, both ends move too) */
export function movePart<T extends Part>(p: T, x: number, y: number): T {
  if (p.type !== 'line') return { ...p, x, y }
  const dx = x - p.x
  const dy = y - p.y
  const l = p as LinePart
  return { ...l, x, y, start: { ...l.start, x: l.start.x + dx, y: l.start.y + dy }, end: { ...l.end, x: l.end.x + dx, y: l.end.y + dy } } as T
}

/** Length (mm) and angle (degrees; right = 0, counterclockwise is positive) of a line */
export function lineVector(p: LinePart): { length: number; angle: number } {
  const dx = p.end.x - p.start.x
  const dy = p.end.y - p.start.y
  return { length: Math.hypot(dx, dy), angle: (Math.atan2(-dy, dx) * 180) / Math.PI }
}

/** Set the end point from the length and angle, keeping the start point (the end is detached) */
export function setLineVector(p: LinePart, length: number, angle: number): LinePart {
  const r = (angle * Math.PI) / 180
  const end: LineEnd = { x: p.start.x + Math.cos(r) * length, y: p.start.y - Math.sin(r) * length, arrow: p.end.arrow }
  return { ...p, end, ...lineBox(p.start, end) }
}

export function createSection(kind: SectionKind): Section {
  return { id: newId('sec'), kind, height: kind === 'content' ? 60 : 20, parts: [] }
}

export function defaultPage(): PageSettings {
  return {
    size: 'A4',
    orientation: 'portrait',
    width: 210,
    height: 297,
    margin: { top: 12, right: 15, bottom: 12, left: 15 },
    headerOn: 'all',
    footerOn: 'all',
  }
}

export function createEmptyDesign(name = '新しいテンプレート'): TemplateDesign {
  return {
    format: TEMPLATE_FORMAT,
    version: TEMPLATE_VERSION,
    name,
    page: defaultPage(),
    defaults: { font: { size: 10, family: 'gothic', color: '#000000' } },
    sections: [],
    variables: [],
    dummy: {},
  }
}

function place<T extends Part>(p: T, x: number, y: number, patch: Partial<T> = {}): T {
  return { ...p, x, y, ...patch }
}

/** Sample (invoice) */
const SAMPLE_TEXTS = {
  ja: { name: '請求書サンプル', title: '御 請 求 書', issued: '発行日：', amount: 'ご請求金額　¥{{total|#,##0}}-', note: '備考：{{note}}' },
  en: { name: 'Invoice sample', title: 'INVOICE', issued: 'Issued: ', amount: 'Amount due  {{total|#,##0}}', note: 'Note: {{note}}' },
} as const

/** Sample (invoice); `locale` picks the language of its texts (default 'ja') */
export function createSampleDesign(locale: Locale = 'ja'): TemplateDesign {
  const S = SAMPLE_TEXTS[locale]
  const d = createEmptyDesign(S.name)
  const header = createSection('header')
  header.height = 22
  header.parts = [
    place(createPart('title', locale), 30, 2, { w: 120, text: S.title } as Partial<Part>),
    place(createPart('datetime', locale), 120, 15, { w: 60, variable: 'issueDate', prefix: S.issued } as Partial<Part>),
  ]
  const content = createSection('content')
  content.height = 86
  const table = createTable(locale)
  content.parts = [
    place(createPart('recipient', locale), 0, 0),
    place(createPart('address'), 100, 0, { w: 80, h: 14 } as Partial<Part>),
    place(createPart('phone'), 100, 14, { w: 80, h: 9, layout: 'stack' } as Partial<Part>),
    place(createPart('label'), 0, 24, {
      w: 90,
      h: 8,
      text: S.amount,
      style: { vAlign: 'middle', font: { size: 13, bold: true }, border: line(0.75) },
    } as Partial<Part>),
    { ...table, x: 0, y: 38, w: 180, columns: table.columns.map((c, i) => ({ ...c, size: [90, 25, 30, 35][i] })) },
    place(createPart('label'), 0, 68, { w: 180, h: 14, text: S.note, style: { border: line(0.5, 'dashed', '#888888') } } as Partial<Part>),
  ]
  const footer = createSection('footer')
  footer.height = 10
  footer.parts = [
    createLine(0, 0.5, 180, 0.5, line(0.5, 'solid', '#999999')),
    place(createPart('label'), 60, 3, { w: 60, h: 6, text: '{{_page}} / {{_pages}}', style: { align: 'center', vAlign: 'middle', font: { size: 9 } } } as Partial<Part>),
  ]
  d.sections = [header, content, footer]
  d.variables = detectVariables(d)
  d.dummy = createDummyData(d)
  return d
}

/* ---------- Style merging ---------- */

/** Later styles win. Undefined entries are ignored, and `font` is merged per property */
export function mergeStyle(...styles: (BoxStyle | undefined)[]): BoxStyle {
  const out: BoxStyle = {}
  const font: Record<string, unknown> = {}
  for (const s of styles) {
    if (!s) continue
    for (const [k, v] of Object.entries(s)) {
      if (v === undefined || v === null || v === '') continue
      if (k === 'font') {
        for (const [fk, fv] of Object.entries(v as object)) if (fv !== undefined && fv !== null && fv !== '') font[fk] = fv
      } else (out as Record<string, unknown>)[k] = v
    }
  }
  out.font = font
  return out
}

/* ---------- Tables ---------- */

export interface GridCell {
  /** Line index (counted through header / data / footer) and field position */
  line: number
  field: number
  lineSpan: number
  fieldSpan: number
  cell: TableCell
}

/** List the cells to draw, taking spans into account (covered cells are omitted) */
export function layoutBand(lines: TableLine[], fieldCount: number): GridCell[] {
  const covered = new Set<string>()
  const out: GridCell[] = []
  lines.forEach((ln, li) => {
    for (let fi = 0; fi < fieldCount; fi++) {
      if (covered.has(`${li},${fi}`)) continue
      const c = ln.cells[fi] ?? { text: '' }
      const fieldSpan = Math.max(1, Math.min(c.colSpan ?? 1, fieldCount - fi))
      const lineSpan = Math.max(1, Math.min(c.rowSpan ?? 1, lines.length - li))
      for (let a = 0; a < lineSpan; a++) for (let b = 0; b < fieldSpan; b++) if (a || b) covered.add(`${li + a},${fi + b}`)
      out.push({ line: li, field: fi, lineSpan, fieldSpan, cell: c })
    }
  })
  return out
}

export interface CellBox {
  x: number
  y: number
  w: number
  h: number
}

/**
 * Where a cell's graphic and text go. `r` is the cell, `k` the units per mm (the result is in the same units as `r`).
 * In fill mode the text always covers the whole cell.
 */
export function cellGraphicLayout(g: CellGraphic, r: CellBox, k: number): { graphic: CellBox; text: CellBox } {
  const n = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
  const inset = Math.max(0, n(g.inset, 0.5)) * k
  const inner = { x: r.x + inset, y: r.y + inset, w: Math.max(0, r.w - inset * 2), h: Math.max(0, r.h - inset * 2) }
  if (g.place !== 'box') return { graphic: inner, text: r }
  const w = Math.min(inner.w, Math.max(0, n(g.w, 10)) * k)
  const h = Math.min(inner.h, Math.max(0, n(g.h, 10)) * k)
  const a = g.align ?? 'center'
  const v = g.vAlign ?? 'middle'
  const x = (a === 'left' ? inner.x : a === 'right' ? inner.x + inner.w - w : inner.x + (inner.w - w) / 2) + n(g.dx, 0) * k
  const y = (v === 'top' ? inner.y : v === 'bottom' ? inner.y + inner.h - h : inner.y + (inner.h - h) / 2) + n(g.dy, 0) * k
  const graphic = { x, y, w, h }
  const gap = n(g.gap, 1) * k
  const right = r.x + r.w
  const bottom = r.y + r.h
  let text: CellBox = r
  switch (g.textPos) {
    case 'left':
      text = { x: r.x, y: r.y, w: Math.max(0, Math.min(right, x - gap) - r.x), h: r.h }
      break
    case 'right': {
      const tx = Math.max(r.x, x + w + gap)
      text = { x: tx, y: r.y, w: Math.max(0, right - tx), h: r.h }
      break
    }
    case 'top':
      text = { x: r.x, y: r.y, w: r.w, h: Math.max(0, Math.min(bottom, y - gap) - r.y) }
      break
    case 'bottom': {
      const ty = Math.max(r.y, y + h + gap)
      text = { x: r.x, y: ty, w: r.w, h: Math.max(0, bottom - ty) }
      break
    }
  }
  return { graphic, text }
}

/** Match the number of header / footer cells to the number of columns */
export function normalizeTable(t: TablePart): TablePart {
  const n = t.columns.length
  const fix = (lines: TableLine[]) =>
    lines.map((l) => ({ ...l, cells: Array.from({ length: n }, (_, i) => l.cells[i] ?? { text: '' }) }))
  return { ...t, header: fix(t.header), footer: fix(t.footer) }
}

/**
 * Data rows shown in the designer: `minRows` (at least one sample row), or none for a fixed table
 * (no data variable and no minimum rows; it outputs only its header / footer lines)
 */
export function tableDesignRows(t: TablePart): number {
  return t.dataVar || t.minRows > 0 ? Math.max(1, t.minRows) : 0
}

/** Design size of a table (mm) */
export function tableDesignSize(t: TablePart, rows = tableDesignRows(t)): { w: number; h: number } {
  const fields = t.columns.reduce((s, c) => s + c.size, 0)
  const lines = [...t.header, ...t.footer].reduce((s, l) => s + l.size, 0) + rows * t.rowSize
  return t.direction === 'horizontal' ? { w: fields, h: lines } : { w: lines, h: fields }
}

/* ---------- Variables ---------- */

const RESERVED = new Set(['_page', '_pages', '_no', '_now'])

function keysIn(text: string | undefined): string[] {
  if (!text) return []
  const out: string[] = []
  for (const m of text.matchAll(PLACEHOLDER)) {
    const key = m[1].trim()
    if (RESERVED.has(key) || AGGREGATE.test(key)) continue
    out.push(key.split('.')[0])
  }
  return out
}

function textsOf(p: Part): string[] {
  switch (p.type) {
    case 'label':
    case 'title':
      return [p.text]
    case 'datetime':
      return []
    case 'address':
      return [p.postal, p.address]
    case 'phone':
      return [p.tel, p.fax]
    case 'recipient':
      return [p.company, p.department, p.name]
    case 'line':
    case 'image':
      return []
    case 'shape':
      return [p.text]
    case 'table':
      return [...p.header, ...p.footer].flatMap((l) => l.cells.map((c) => c.text))
  }
}

/** Detect variables from the parts and return the list, keeping existing definitions (type, label, value) */
export function detectVariables(d: TemplateDesign): VariableDef[] {
  const found = new Map<string, VariableDef>()
  const add = (name: string, type: VariableDef['type'], fields?: string[]) => {
    if (!name) return
    const cur = found.get(name)
    if (cur) {
      if (type === 'array') {
        cur.type = 'array'
        cur.fields = [...new Set([...(cur.fields ?? []), ...(fields ?? [])])]
      }
      return
    }
    found.set(name, { name, type, fields })
  }
  for (const s of d.sections) {
    for (const p of s.parts) {
      if (p.type === 'datetime' && p.variable) add(p.variable, 'date')
      if (p.type === 'image' && p.variable) add(p.variable, 'image')
      if (p.type === 'table') {
        const fields = new Set<string>()
        for (const c of p.columns) {
          if (c.field) fields.add(c.field)
          for (const k of keysIn(c.text)) fields.add(k)
        }
        for (const l of p.footer) for (const c of l.cells) for (const m of c.text.matchAll(PLACEHOLDER)) {
          const agg = AGGREGATE.exec(m[1].trim())
          if (agg?.[2]) fields.add(agg[2])
        }
        add(p.dataVar, 'array', [...fields])
      }
      for (const k of textsOf(p).flatMap(keysIn)) add(k, 'string')
    }
  }
  const prev = new Map(d.variables?.map((v) => [v.name, v]))
  return [...found.values()].map((v) => {
    const old = prev.get(v.name)
    if (!old) return v
    // Table data and images get their type from how they are used; string / number / date keep the user's choice
    const fixed = v.type === 'array' || v.type === 'image'
    const type = fixed || old.type === 'array' || old.type === 'image' ? v.type : old.type
    return { ...v, type, label: old.label, value: old.value }
  })
}

function sampleScalar(name: string, type: VariableDef['type']): unknown {
  const n = name.toLowerCase()
  if (type === 'date' || /date|日付|日$/.test(n)) return '2026-11-28'
  if (type === 'number' || /total|amount|price|sum|合計|金額/.test(n)) return 123456
  if (/postal|zip|郵便/.test(n)) return '100-0001'
  if (/fax/.test(n)) return '03-1234-5679'
  if (/tel|phone|電話/.test(n)) return '03-1234-5678'
  if (/address|住所/.test(n)) return '東京都千代田区千代田1-1\nサンプルビル 3F'
  if (/company|会社/.test(n)) return '株式会社サンプル'
  if (/dept|department|部署/.test(n)) return '営業部'
  if (/name|氏名|名前/.test(n)) return '山田 太郎'
  if (/title|タイトル/.test(n)) return 'サンプル'
  if (/note|memo|備考/.test(n)) return 'お振込手数料はご負担ください。'
  return 'サンプル'
}

function sampleField(field: string, i: number): unknown {
  const f = field.toLowerCase()
  if (/qty|quantity|count|数量/.test(f)) return (i % 4) + 1
  if (/price|単価/.test(f)) return [1200, 3500, 800, 15000, 2400][i % 5]
  if (/amount|金額|total|小計/.test(f)) return [1200, 7000, 2400, 60000, 2400][i % 5]
  if (/date|日付/.test(f)) return `2026-11-${pad2(i + 1)}`
  return `${field} ${i + 1}`
}
const pad2 = (n: number) => String(n).padStart(2, '0')

/** Create dummy data from the variables (existing dummy values are kept) */
export function createDummyData(d: TemplateDesign, rows = 5): Record<string, unknown> {
  const out: Record<string, unknown> = { ...d.dummy }
  for (const v of d.variables) {
    if (out[v.name] !== undefined || v.type === 'image') continue
    if (v.type === 'array') {
      out[v.name] = Array.from({ length: rows }, (_, i) =>
        Object.fromEntries((v.fields ?? []).map((f) => [f, sampleField(f, i)])),
      )
    } else out[v.name] = sampleScalar(v.name, v.type)
  }
  return out
}

/** Turn the variables' values into a data object */
export function valuesOf(d: TemplateDesign): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const v of d.variables) if (v.value !== undefined) out[v.name] = v.value
  return out
}

/* ---------- Load / save ---------- */

export class TemplateFormatError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'TemplateFormatError'
  }
}

/** Validate a JSON string or object as a template and fill in defaults */
export function parseDesign(src: string | unknown): TemplateDesign {
  let obj: unknown = src
  if (typeof src === 'string') {
    try {
      obj = JSON.parse(src)
    } catch (e) {
      throw new TemplateFormatError('テンプレートの JSON を読み取れません: ' + (e instanceof Error ? e.message : String(e)))
    }
  }
  const o = obj as Partial<TemplateDesign> | null
  if (!o || typeof o !== 'object' || o.format !== TEMPLATE_FORMAT) {
    throw new TemplateFormatError('pdfjs テンプレートではありません（format が違います）')
  }
  if ((o.version ?? 0) > TEMPLATE_VERSION) throw new TemplateFormatError(`未対応のバージョンです: ${o.version}`)
  const base = createEmptyDesign()
  const d: TemplateDesign = {
    ...base,
    ...o,
    format: TEMPLATE_FORMAT,
    version: TEMPLATE_VERSION,
    page: { ...base.page, ...o.page, margin: { ...base.page.margin, ...o.page?.margin } },
    defaults: { font: { ...base.defaults.font, ...o.defaults?.font } },
    sections: Array.isArray(o.sections) ? o.sections : [],
    variables: Array.isArray(o.variables) ? o.variables : [],
    dummy: o.dummy && typeof o.dummy === 'object' ? o.dummy : {},
  }
  d.sections = d.sections.map((s) => ({
    ...s,
    parts: syncLines((s.parts ?? []).map((p) => (p.type === 'table' ? normalizeTable(p) : p.type === 'line' ? normalizeLine(p) : p))),
  }))
  return d
}

/** Serialize a template to a JSON string */
export function stringifyDesign(d: TemplateDesign, pretty = true): string {
  return JSON.stringify(d, null, pretty ? 2 : undefined)
}
