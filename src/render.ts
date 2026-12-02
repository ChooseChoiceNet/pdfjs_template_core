/**
 * Template + data → PDF (generated with pdf-lib).
 * Internally, coordinates are in pt with the origin at the top-left of the page (y grows downward), converted to pdf-lib's bottom-left origin when drawing.
 */
import fontkit from '@pdf-lib/fontkit'
import {
  degrees,
  drawText as drawTextOps,
  LineCapStyle,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFString,
  rgb,
  StandardFonts,
  type PDFFont,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib'
import { extractFont, isCollection } from './fontfile'
import { fillText, formatDate, formatValue, getPath, resolveKey, toDate, type FillContext } from './format'
import { cellGraphicLayout, layoutBand, mergeStyle, MM_TO_PT, normalizeLine, pageSizeMm, syncLines } from './model'
import { arrowHead, shapePath, shapeTextBox } from './shapes'
import { bandEdges, type SideInfo } from './tableBorders'
import type {
  BoxStyle,
  ShapeKind,
  ShapePart,
  FontBytes,
  FontDef,
  FontSet,
  LinePart,
  LineDef,
  Part,
  PdfVersion,
  RenderOptions,
  Section,
  TableCell,
  TableLine,
  TablePart,
  TemplateDesign,
} from './types'

const mm = (v: number) => v * MM_TO_PT

interface Rect {
  x: number
  y: number
  w: number
  h: number
}

function color(hex: string | undefined, fallback = '#000000') {
  let s = (hex || fallback).replace('#', '')
  if (s.length === 3) s = s.replace(/./g, (c) => c + c)
  const n = parseInt(s.slice(0, 6), 16)
  if (Number.isNaN(n)) return rgb(0, 0, 0)
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}

/**
 * Slant of simulated italics, in degrees (same as the PHP version's SkewX(12)).
 * pdf-lib's names are the reverse of what one expects: it builds the text matrix as
 * [cos r, sin r + tan(xSkew), -sin r + tan(ySkew), cos r], so xSkew tilts the baseline
 * and ySkew leans the glyphs. An italic needs [1 0 tan(12°) 1], i.e. ySkew.
 */
const ITALIC_ANGLE = 12

interface DrawTextOpts {
  x: number
  y: number
  size: number
  color: ReturnType<typeof rgb>
  italic?: boolean
}

interface FontEntry {
  width(text: string, size: number): number
  draw(page: PDFPage, text: string, o: DrawTextOpts): void
  /** Replace characters the font cannot represent */
  sanitize(text: string): string
  /** No bold font is available, so bold is simulated by overprinting */
  fakeBold: boolean
}

/** A pdf-lib font (embedded / standard font) */
function libFont(font: PDFFont, fakeBold: boolean, standard: boolean): FontEntry {
  const safe = new Map<string, boolean>()
  return {
    fakeBold,
    width: (t, size) => font.widthOfTextAtSize(t, size),
    draw: (page, t, o) => page.drawText(t, { x: o.x, y: o.y, size: o.size, font, color: o.color, ...(o.italic ? { ySkew: degrees(ITALIC_ANGLE) } : {}) }),
    sanitize: (text) => {
      if (!standard) return text
      let out = ''
      for (const ch of text) {
        let ok = safe.get(ch)
        if (ok === undefined) {
          try {
            font.widthOfTextAtSize(ch, 10)
            ok = true
          } catch {
            ok = false
          }
          safe.set(ch, ok)
        }
        out += ok ? ch : '?'
      }
      return out
    },
  }
}

interface FontMetrics {
  postscriptName: string
  /** Widths of ASCII 0x20–0x7E (in 1/1000 em) */
  ascii: number[]
  ascent: number
  descent: number
  capHeight: number
  bbox: [number, number, number, number]
}

function metricsOf(bytes: Uint8Array | undefined, fallbackName: string): FontMetrics {
  const fallback: FontMetrics = {
    postscriptName: fallbackName.replace(/[\s()<>[\]{}/%]+/g, ''),
    ascii: Array.from({ length: 95 }, () => 500),
    ascent: 880,
    descent: -120,
    capHeight: 700,
    bbox: [-100, -150, 1100, 950],
  }
  if (!bytes) return fallback
  try {
    const f = fontkit.create(bytes as never) as unknown as {
      postscriptName?: string
      unitsPerEm: number
      ascent: number
      descent: number
      capHeight?: number
      bbox: { minX: number; minY: number; maxX: number; maxY: number }
      glyphForCodePoint(c: number): { advanceWidth: number }
    }
    const k = 1000 / f.unitsPerEm
    return {
      postscriptName: f.postscriptName || fallback.postscriptName,
      ascii: Array.from({ length: 95 }, (_, i) => Math.round(f.glyphForCodePoint(0x20 + i).advanceWidth * k) || 500),
      ascent: Math.round(f.ascent * k),
      descent: Math.round(f.descent * k),
      capHeight: Math.round((f.capHeight ?? f.ascent * 0.8) * k),
      bbox: [f.bbox.minX, f.bbox.minY, f.bbox.maxX, f.bbox.maxY].map((v) => Math.round(v * k)) as FontMetrics['bbox'],
    }
  } catch {
    return fallback
  }
}

/**
 * A font that is not embedded. Only its name is written, and it is rendered with the viewer's font (or a substitute).
 * Written as Type0 + UniJIS-UCS2-H (Adobe-Japan1) so that Japanese text works too.
 * Widths are declared in the PDF as: ASCII = the font's widths, half-width kana = half width, everything else = full width.
 */
function namedFont(doc: PDFDocument, m: FontMetrics, fakeBold: boolean): FontEntry {
  const c = doc.context
  const halfKana = (cp: number) => cp >= 0xff61 && cp <= 0xff9f
  const descriptor = c.register(
    c.obj({
      Type: 'FontDescriptor',
      FontName: PDFName.of(m.postscriptName),
      Flags: 4,
      FontBBox: m.bbox,
      ItalicAngle: 0,
      Ascent: m.ascent,
      Descent: m.descent,
      CapHeight: m.capHeight,
      StemV: 80,
    }),
  )
  const cid = c.register(
    c.obj({
      Type: 'Font',
      Subtype: 'CIDFontType2',
      BaseFont: PDFName.of(m.postscriptName),
      CIDSystemInfo: c.obj({ Registry: PDFString.of('Adobe'), Ordering: PDFString.of('Japan1'), Supplement: 6 }),
      FontDescriptor: descriptor,
      DW: 1000,
      W: [1, m.ascii, 327, 389, 500],
    }),
  )
  const ref = c.register(
    c.obj({
      Type: 'Font',
      Subtype: 'Type0',
      BaseFont: PDFName.of(`${m.postscriptName}-UniJIS-UCS2-H`),
      Encoding: 'UniJIS-UCS2-H',
      DescendantFonts: [cid],
    }),
  )
  const keys = new Map<PDFPage, PDFName>()
  const widthOf = (cp: number) => (cp >= 0x20 && cp <= 0x7e ? m.ascii[cp - 0x20] : halfKana(cp) ? 500 : cp < 0x20 ? 0 : 1000)
  return {
    fakeBold,
    width: (t, size) => {
      let w = 0
      for (const ch of t) w += widthOf(ch.codePointAt(0)!)
      return (w / 1000) * size
    },
    draw: (page, t, o) => {
      let key = keys.get(page)
      if (!key) keys.set(page, (key = page.node.newFontDictionary('NF', ref)))
      let hex = ''
      for (const ch of t) {
        const cp = ch.codePointAt(0)!
        hex += (cp > 0xffff ? 0x3f : cp).toString(16).padStart(4, '0')
      }
      page.pushOperators(
        ...drawTextOps(PDFHexString.of(hex), {
          color: o.color,
          font: key,
          size: o.size,
          rotate: degrees(0),
          xSkew: degrees(0),
          ySkew: degrees(o.italic ? ITALIC_ANGLE : 0),
          x: o.x,
          y: o.y,
        }),
      )
    },
    // Characters outside UCS-2 (emoji, etc.) become "?"
    sanitize: (text) => [...text].map((ch) => (ch.codePointAt(0)! > 0xffff ? '?' : ch)).join(''),
  }
}

const toU8 = (b: FontBytes | undefined) => (!b ? undefined : b instanceof Uint8Array ? b : new Uint8Array(b))

/** Font key (family name; undefined = gothic) */
export const familyKey = (f: FontDef | undefined) => f?.family || 'gothic'

class Fonts {
  private cache = new Map<string, FontEntry>()
  private doc: PDFDocument
  private set: FontSet
  private subset: boolean
  private embed: (family: string) => boolean

  constructor(doc: PDFDocument, set: FontSet, subset: boolean, embed: (family: string) => boolean) {
    this.doc = doc
    this.set = set
    this.subset = subset
    this.embed = embed
  }

  async prepare(keys: Set<string>) {
    for (const key of keys) await this.load(key)
  }

  /** Font bytes for a family and weight */
  private bytesFor(family: string, bold: boolean): { bytes?: Uint8Array; realBold: boolean } {
    const s = this.set
    if (family === 'gothic' || family === 'mincho') {
      const pick =
        family === 'mincho'
          ? bold
            ? (s.minchoBold ?? s.mincho ?? s.gothicBold ?? s.gothic)
            : (s.mincho ?? s.gothic)
          : bold
            ? (s.gothicBold ?? s.gothic ?? s.minchoBold ?? s.mincho)
            : (s.gothic ?? s.mincho)
      return { bytes: toU8(pick), realBold: family === 'mincho' ? !!s.minchoBold : !!s.gothicBold }
    }
    const c = s.custom?.[family]
    return { bytes: toU8(bold ? (c?.bold ?? c?.regular) : (c?.regular ?? c?.bold)), realBold: !!c?.bold }
  }

  private async load(key: string): Promise<FontEntry> {
    const hit = this.cache.get(key)
    if (hit) return hit
    const i = key.lastIndexOf(':')
    const family = key.slice(0, i)
    const bold = key.slice(i + 1) === 'bold'
    const builtin = family === 'gothic' || family === 'mincho'
    const { bytes: raw, realBold } = this.bytesFor(family, bold)
    const bytes = raw && isCollection(raw) ? await extractFont(raw, 0) : raw
    const fake = bold && !realBold
    let entry: FontEntry
    if (bytes && this.embed(family)) {
      entry = libFont(await this.doc.embedFont(bytes, { subset: this.subset }), fake, false)
    } else if (bytes || !builtin) {
      // Not embedded (or a system font without a font file) → referenced by name
      entry = namedFont(this.doc, metricsOf(bytes, family), fake)
    } else {
      const name =
        family === 'mincho'
          ? bold ? StandardFonts.TimesRomanBold : StandardFonts.TimesRoman
          : bold ? StandardFonts.HelveticaBold : StandardFonts.Helvetica
      entry = libFont(await this.doc.embedFont(name), false, true)
    }
    this.cache.set(key, entry)
    return entry
  }

  get(f: FontDef): FontEntry {
    const key = `${familyKey(f)}:${f.bold ? 'bold' : 'regular'}`
    const e = this.cache.get(key)
    if (!e) throw new Error('font not prepared: ' + key)
    return e
  }
}

/* ---------- Lines ---------- */

function drawSeg(page: PDFPage, x1: number, y1: number, x2: number, y2: number, ln: LineDef | undefined) {
  if (!ln || ln.style === 'none' || !(ln.width > 0)) return
  const H = page.getHeight()
  const w = ln.width
  const c = color(ln.color)
  const base = { color: c, thickness: w }
  const seg = (ax: number, ay: number, bx: number, by: number, extra: object = {}) =>
    page.drawLine({ start: { x: ax, y: H - ay }, end: { x: bx, y: H - by }, ...base, ...extra })
  switch (ln.style) {
    case 'dashed':
      seg(x1, y1, x2, y2, { dashArray: [Math.max(3, w * 4), Math.max(2, w * 2.5)] })
      break
    case 'dotted':
      seg(x1, y1, x2, y2, { dashArray: [0.001, Math.max(1.5, w * 2.2)], lineCap: LineCapStyle.Round })
      break
    case 'double': {
      const len = Math.hypot(x2 - x1, y2 - y1) || 1
      const nx = -(y2 - y1) / len
      const ny = (x2 - x1) / len
      const t = Math.max(0.3, w / 3)
      const off = Math.max(t * 1.5, w / 2)
      seg(x1 + nx * off, y1 + ny * off, x2 + nx * off, y2 + ny * off, { thickness: t })
      seg(x1 - nx * off, y1 - ny * off, x2 - nx * off, y2 - ny * off, { thickness: t })
      break
    }
    default:
      seg(x1, y1, x2, y2)
  }
}

function drawRectBorder(page: PDFPage, r: Rect, ln: LineDef | undefined) {
  drawSeg(page, r.x, r.y, r.x + r.w, r.y, ln)
  drawSeg(page, r.x, r.y + r.h, r.x + r.w, r.y + r.h, ln)
  drawSeg(page, r.x, r.y, r.x, r.y + r.h, ln)
  drawSeg(page, r.x + r.w, r.y, r.x + r.w, r.y + r.h, ln)
}

function fillRect(page: PDFPage, r: Rect, bg: string | undefined) {
  if (!bg) return
  page.drawRectangle({ x: r.x, y: page.getHeight() - r.y - r.h, width: r.w, height: r.h, color: color(bg) })
}

/* ---------- Text ---------- */

function wrap(text: string, font: Pick<FontEntry, 'width'>, size: number, maxW: number): string[] {
  const out: string[] = []
  for (const para of text.split(/\r?\n/)) {
    if (maxW <= 0 || font.width(para, size) <= maxW) {
      out.push(para)
      continue
    }
    let cur = ''
    for (const ch of para) {
      const next = cur + ch
      if (cur && font.width(next, size) > maxW) {
        // Line-start kinsoku: keep punctuation and closing brackets on the previous line
        if (/[、。，．,.）」』】〕!?！？ー]/.test(ch)) {
          out.push(next)
          cur = ''
          continue
        }
        out.push(cur)
        cur = ch
      } else cur = next
    }
    out.push(cur)
  }
  return out
}

function drawTextBox(page: PDFPage, fonts: Fonts, text: string, r: Rect, s: BoxStyle, padDefault: [number, number]) {
  if (!text) return
  const f = s.font ?? {}
  const size = f.size ?? 10
  const fe = fonts.get(f)
  text = fe.sanitize(text)
  const padX = s.padding !== undefined ? mm(s.padding) : mm(padDefault[0])
  const padY = s.padding !== undefined ? mm(s.padding) : mm(padDefault[1])
  const innerW = r.w - padX * 2
  const lines = wrap(text, fe, size, innerW)
  const lh = size * 1.25
  const total = lines.length * lh
  const v = s.vAlign ?? 'top'
  let top = v === 'top' ? r.y + padY : v === 'bottom' ? r.y + r.h - padY - total : r.y + (r.h - total) / 2
  const H = page.getHeight()
  const c = color(f.color)
  for (const ln of lines) {
    const w = fe.width(ln, size)
    const a = s.align ?? 'left'
    const x = a === 'left' ? r.x + padX : a === 'right' ? r.x + r.w - padX - w : r.x + (r.w - w) / 2
    const baseline = top + (lh - size) / 2 + size * 0.86
    const opts = { x, y: H - baseline, size, color: c, italic: f.italic }
    if (ln) {
      fe.draw(page, ln, opts)
      if (fe.fakeBold) {
        fe.draw(page, ln, { ...opts, x: x + size * 0.025 })
        fe.draw(page, ln, { ...opts, x: x + size * 0.05 })
      }
    }
    const th = Math.max(0.4, size / 18)
    if (f.underline && w) page.drawLine({ start: { x, y: H - baseline - size * 0.12 }, end: { x: x + w, y: H - baseline - size * 0.12 }, thickness: th, color: c })
    if (f.strike && w) page.drawLine({ start: { x, y: H - baseline + size * 0.3 }, end: { x: x + w, y: H - baseline + size * 0.3 }, thickness: th, color: c })
    top += lh
  }
}

/* ---------- Parts ---------- */

function partText(p: Part, ctx: FillContext): string {
  const f = (t: string) => fillText(t, ctx)
  switch (p.type) {
    case 'label':
    case 'title':
      return f(p.text)
    case 'datetime': {
      const raw = p.variable ? getPath(ctx.data, p.variable) : (ctx.now ?? new Date())
      const d = toDate(raw)
      return (p.prefix ?? '') + (d ? formatDate(d, p.format || 'yyyy/MM/dd') : formatValue(raw))
    }
    case 'address': {
      const postal = f(p.postal)
      const addr = f(p.address)
      return [postal ? (p.postalMark ? '〒' : '') + postal : '', addr].filter(Boolean).join('\n')
    }
    case 'phone': {
      const items = [
        [p.telLabel, f(p.tel)],
        [p.faxLabel, f(p.fax)],
      ]
        .filter(([, v]) => v)
        .map(([l, v]) => (l ? `${l}: ${v}` : v))
      return items.join(p.layout === 'stack' ? '\n' : '　')
    }
    case 'recipient': {
      const name = f(p.name)
      return [f(p.company), f(p.department), name ? `${name}${p.honorific ? ' ' + p.honorific : ''}` : ''].filter(Boolean).join('\n')
    }
    default:
      return ''
  }
}

interface Ctx {
  doc: PDFDocument
  fonts: Fonts
  design: TemplateDesign
  data: Record<string, unknown>
  now: Date
  pages: PDFPage[]
  /** Body area (pt, from the top of the page) */
  bodyTop: (pageIndex: number) => number
  bodyBottom: number
  newPage: () => number
  /** Draw operations. Run in stacking order (z) after the layout is decided */
  ops: { z: number; seq: number; run: () => void }[]
  /** Images in use (data URL → embedded image) */
  images: Map<string, PDFImage | null>
}

function queue(ctx: Ctx, z: number, run: () => void) {
  ctx.ops.push({ z, seq: ctx.ops.length, run })
}

/** Page number at run time (the total page count is known after the whole layout) */
const pageInfo = (ctx: Ctx, pageIndex: number) => ({ page: pageIndex + 1, pages: ctx.pages.length })

/* ---------- Images and shapes ---------- */

/** Data URL (PNG / JPEG) → bytes */
function dataUrlBytes(src: string): { bytes: Uint8Array; kind: 'png' | 'jpg' } | null {
  const m = /^data:image\/(png|jpe?g);base64,(.*)$/i.exec(src.trim())
  if (!m) return null
  const bin = atob(m[2])
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return { bytes, kind: m[1].toLowerCase() === 'png' ? 'png' : 'jpg' }
}

/** Use the variable's value (a data URL) when present, otherwise the fixed image */
function pickImage(variableValue: unknown, src: string | undefined): string {
  return typeof variableValue === 'string' && variableValue.startsWith('data:') ? variableValue : (src ?? '')
}

function needImage(ctx: Ctx, src: string) {
  if (src && !ctx.images.has(src)) ctx.images.set(src, null)
}

async function embedImages(ctx: Ctx) {
  for (const src of ctx.images.keys()) {
    const d = dataUrlBytes(src)
    if (!d) continue
    try {
      ctx.images.set(src, await (d.kind === 'png' ? ctx.doc.embedPng(d.bytes) : ctx.doc.embedJpg(d.bytes)))
    } catch {
      // Broken images are not drawn
    }
  }
}

function drawImageIn(ctx: Ctx, page: PDFPage, src: string, r: Rect, fit: 'contain' | 'stretch' | undefined, s: BoxStyle) {
  const img = ctx.images.get(src)
  if (!img) return
  let { x, y, w, h } = r
  if (fit !== 'stretch') {
    const k = Math.min(r.w / img.width, r.h / img.height)
    w = img.width * k
    h = img.height * k
    x = s.align === 'left' ? r.x : s.align === 'right' ? r.x + r.w - w : r.x + (r.w - w) / 2
    y = s.vAlign === 'top' ? r.y : s.vAlign === 'bottom' ? r.y + r.h - h : r.y + (r.h - h) / 2
  }
  page.drawImage(img, { x, y: page.getHeight() - y - h, width: w, height: h })
}

function drawShapeIn(page: PDFPage, kind: ShapeKind, r: Rect, fill: string | undefined, ln: LineDef | undefined, radiusMm?: number) {
  const stroke = !!ln && ln.style !== 'none' && ln.width > 0
  if (!fill && !stroke) return
  // pdf-lib decides fill / stroke by the presence of color / borderColor, so pass only what is used
  const opts: Record<string, unknown> = { x: r.x, y: page.getHeight() - r.y }
  if (fill) opts.color = color(fill)
  if (stroke) {
    opts.borderColor = color(ln!.color)
    opts.borderWidth = ln!.width
    if (ln!.style === 'dashed') opts.borderDashArray = [Math.max(3, ln!.width * 4), Math.max(2, ln!.width * 2.5)]
    if (ln!.style === 'dotted') {
      opts.borderDashArray = [0.001, Math.max(1.5, ln!.width * 2.2)]
      opts.borderLineCap = LineCapStyle.Round
    }
  }
  page.drawSvgPath(shapePath(kind, r.w, r.h, radiusMm !== undefined ? mm(radiusMm) : 0), opts)
}

function drawShapePart(ctx: Ctx, page: PDFPage, p: ShapePart, r: Rect, s: BoxStyle, fctx: FillContext) {
  drawShapeIn(page, p.shape, r, p.fill, p.stroke, p.radius)
  const tb = shapeTextBox(p.shape, r.w, r.h)
  drawTextBox(page, ctx.fonts, fillText(p.text, fctx), { x: r.x + tb.x, y: r.y + tb.y, w: tb.w, h: tb.h }, { align: 'center', vAlign: 'middle', ...s }, [1, 0.5])
}

/** Line (X / Y = page position of the top-left of the line's bounding box) */
function drawLinePart(page: PDFPage, p: LinePart, X: number, Y: number) {
  const ln = p.line
  if (!ln || ln.style === 'none' || !(ln.width > 0)) return
  let a = { x: X + mm(p.start.x - p.x), y: Y + mm(p.start.y - p.y) }
  let b = { x: X + mm(p.end.x - p.x), y: Y + mm(p.end.y - p.y) }
  const ha = arrowHead(p.start.arrow, a, b, ln.width)
  const hb = arrowHead(p.end.arrow, b, a, ln.width)
  const len = Math.hypot(b.x - a.x, b.y - a.y)
  if (len > 0) {
    const ux = (b.x - a.x) / len
    const uy = (b.y - a.y) / len
    const ca = ha?.cut ?? 0
    const cb = hb?.cut ?? 0
    if (ca + cb < len) {
      a = { x: a.x + ux * ca, y: a.y + uy * ca }
      b = { x: b.x - ux * cb, y: b.y - uy * cb }
      drawSeg(page, a.x, a.y, b.x, b.y, ln)
    }
  }
  const H = page.getHeight()
  for (const h of [ha, hb]) {
    if (!h) continue
    const c = color(ln.color)
    page.drawSvgPath(h.d, h.filled ? { x: 0, y: H, color: c } : { x: 0, y: H, borderColor: c, borderWidth: ln.width })
  }
}

/** Draw a part other than a table (including images and shapes) */
function drawSimplePart(ctx: Ctx, page: PDFPage, p: Part, X: number, Y: number, fctx: FillContext) {
  const r = { x: X, y: Y, w: mm(p.w), h: mm(p.h) }
  const s = mergeStyle(ctx.design.defaults, p.style)
  if (p.type === 'image' || p.type === 'shape') {
    fillRect(page, r, s.bg)
    if (p.type === 'image') drawImageIn(ctx, page, pickImage(p.variable ? getPath(ctx.data, p.variable) : undefined, p.src), r, p.fit, s)
    else drawShapePart(ctx, page, p, r, s, fctx)
    drawRectBorder(page, r, s.border)
    return
  }
  if (p.type === 'line') {
    drawLinePart(page, p, X, Y)
    return
  }
  fillRect(page, r, s.bg)
  drawTextBox(page, ctx.fonts, partText(p, fctx), r, s, [0.5, 0.3])
  drawRectBorder(page, r, s.border)
}

/** Queue a part for drawing */
function placeSimplePart(ctx: Ctx, z: number, pageIndex: number, p: Part, X: number, Y: number) {
  if (p.type === 'image') needImage(ctx, pickImage(p.variable ? getPath(ctx.data, p.variable) : undefined, p.src))
  queue(ctx, z, () =>
    drawSimplePart(ctx, ctx.pages[pageIndex], p, X, Y, { data: ctx.data, now: ctx.now, ...pageInfo(ctx, pageIndex) }),
  )
}

/* ---------- Tables ---------- */

interface Unit {
  kind: 'header' | 'body' | 'footer'
  lines: TableLine[]
  /** Data of each row (body only) */
  row?: Record<string, unknown>
  rowIndex?: number
}

function tableRows(ctx: Ctx, t: TablePart): Record<string, unknown>[] {
  const v = getPath(ctx.data, t.dataVar)
  return Array.isArray(v) ? (v as Record<string, unknown>[]) : []
}

function bodyLine(t: TablePart): TableLine {
  return {
    size: t.rowSize,
    cells: t.columns.map((c) => ({
      text: c.text || (c.field && c.graphic?.kind !== 'image' ? `{{${c.field}${c.format ? '|' + c.format : ''}}}` : ''),
      style: c.style,
      graphic: c.graphic,
    })),
  }
}

function styleFor(ctx: Ctx, t: TablePart, u: Unit, cell: TableCell, fieldIndex: number): BoxStyle {
  const band = u.kind === 'header' ? t.headerStyle : u.kind === 'footer' ? t.footerStyle : t.bodyStyle
  const stripe = u.kind === 'body' && t.stripe && (u.rowIndex ?? 0) % 2 === 1 ? { bg: t.stripe } : undefined
  const col = u.kind === 'body' ? t.columns[fieldIndex]?.style : undefined
  return mergeStyle(ctx.design.defaults, t.style, band, stripe, col, u.kind === 'body' ? undefined : cell.style)
}

/** Image of a cell (variables are looked up in the row first, then globally) */
function cellImage(ctx: Ctx, u: Unit, rows: Record<string, unknown>[], cell: TableCell): string {
  const g = cell.graphic
  if (!g || g.kind !== 'image') return ''
  if (u.kind === 'body' && !u.row && g.variable) return ''
  const v = g.variable ? resolveKey(g.variable, { data: ctx.data, row: u.row, rowIndex: u.rowIndex, rows }) : undefined
  return pickImage(v, g.src)
}

/** Where a unit sits among its neighbours, for its borders (`last` is set once the next unit is known) */
interface UnitEdge {
  /** Line-end sides of the unit drawn before it on the same page; null = it starts the table on this page */
  before: (SideInfo | undefined)[] | null
  last: boolean
}

function unitEdges(ctx: Ctx, t: TablePart, u: Unit, edge: UnitEdge) {
  return bandEdges({
    lines: u.lines,
    fieldSizes: t.columns.map((c) => mm(c.size)),
    lineSizes: u.lines.map((l) => mm(l.size)),
    style: (g) => styleFor(ctx, t, u, g.cell, g.field),
    transpose: t.direction === 'vertical',
    before: edge.before,
    last: edge.last,
    inner: t.innerBorder,
    outer: t.outerBorder,
  })
}

/**
 * Queue one unit (header / one data row / footer) for drawing. transpose = vertical table.
 * Returns its edge state (set `last` when it ends the page) and the sides to pass to the next unit.
 */
function placeUnit(
  ctx: Ctx,
  z: number,
  pageIndex: number,
  t: TablePart,
  u: Unit,
  X: number,
  Y: number,
  rows: Record<string, unknown>[],
  before: UnitEdge['before'],
): { edge: UnitEdge; after: (SideInfo | undefined)[] } {
  for (const l of u.lines) for (const c of l.cells) needImage(ctx, cellImage(ctx, u, rows, c))
  const edge: UnitEdge = { before, last: false }
  queue(ctx, z, () => {
    const page = ctx.pages[pageIndex]
    const transpose = t.direction === 'vertical'
    const fieldSizes = t.columns.map((c) => mm(c.size))
    const fieldPos = fieldSizes.reduce<number[]>((a, _s, i) => (a.push(i ? a[i - 1] + fieldSizes[i - 1] : 0), a), [])
    const lineSizes = u.lines.map((l) => mm(l.size))
    const linePos = lineSizes.reduce<number[]>((a, _s, i) => (a.push(i ? a[i - 1] + lineSizes[i - 1] : 0), a), [])
    const sum = (arr: number[], from: number, n: number) => arr.slice(from, from + n).reduce((a, b) => a + b, 0)
    const fctx: FillContext = { data: ctx.data, row: u.row, rowIndex: u.rowIndex, rows, now: ctx.now, ...pageInfo(ctx, pageIndex) }
    for (const g of layoutBand(u.lines, t.columns.length)) {
      const along = sum(fieldSizes, g.field, g.fieldSpan)
      const across = sum(lineSizes, g.line, g.lineSpan)
      const r: Rect = transpose
        ? { x: X + linePos[g.line], y: Y + fieldPos[g.field], w: across, h: along }
        : { x: X + fieldPos[g.field], y: Y + linePos[g.line], w: along, h: across }
      const s = styleFor(ctx, t, u, g.cell, g.field)
      fillRect(page, r, s.bg)
      const gr = g.cell.graphic
      let tr: Rect = r
      if (gr) {
        const lay = cellGraphicLayout(gr, r, mm(1))
        const ir = lay.graphic
        tr = lay.text
        // A placed box aligns the image inside it by the box's own position; fill mode follows the cell's alignment
        const imgAlign: BoxStyle = gr.place === 'box' ? { align: gr.align ?? 'center', vAlign: gr.vAlign ?? 'middle' } : { align: 'center', vAlign: 'middle', ...s }
        if (gr.kind === 'image') drawImageIn(ctx, page, cellImage(ctx, u, rows, g.cell), ir, gr.fit, imgAlign)
        else if (gr.shape && (u.kind !== 'body' || u.row)) drawShapeIn(page, gr.shape, ir, gr.fill, gr.stroke, gr.radius)
      }
      const text = u.kind === 'body' && !u.row ? '' : fillText(g.cell.text, fctx)
      if (tr.w > 0 && tr.h > 0) drawTextBox(page, ctx.fonts, text, tr, { vAlign: 'middle', ...s }, [1, 0.4])
    }
    for (const e of unitEdges(ctx, t, u, edge).segments) drawSeg(page, X + e.x1, Y + e.y1, X + e.x2, Y + e.y2, e.line)
  })
  return { edge, after: unitEdges(ctx, t, u, edge).after }
}

function unitsOf(ctx: Ctx, t: TablePart) {
  const rows = tableRows(ctx, t)
  const count = Math.max(rows.length, t.minRows || 0)
  const body: Unit[] = Array.from({ length: count }, (_, i) => ({
    kind: 'body' as const,
    lines: [bodyLine(t)],
    row: rows[i],
    rowIndex: i,
  }))
  const header: Unit | null = t.header.length ? { kind: 'header', lines: t.header } : null
  const footer: Unit | null = t.footer.length ? { kind: 'footer', lines: t.footer } : null
  return { rows, header, body, footer }
}

const unitSize = (u: Unit) => mm(u.lines.reduce((s, l) => s + l.size, 0))

/** Lay out a table and return the page it ends on and its bottom (pt). paginate = break pages inside content */
function placeTable(ctx: Ctx, z: number, pageIndex: number, t: TablePart, X: number, Y: number, paginate: boolean) {
  const { rows, header, body, footer } = unitsOf(ctx, t)
  const fieldTotal = mm(t.columns.reduce((s, c) => s + c.size, 0))
  // Borders: each unit draws the edges up to the next one; the last unit on a page also draws its closing edge
  let prev: { edge: UnitEdge; after: (SideInfo | undefined)[] } | null = null
  const place = (pi: number, u: Unit, x: number, y: number) => {
    prev = placeUnit(ctx, z, pi, t, u, x, y, rows, prev ? prev.after : null)
  }
  const finish = () => {
    if (prev) prev.edge.last = true
    prev = null
  }

  if (t.direction === 'vertical') {
    // Vertical: headings on the left, data columns to the right (no page breaks)
    let x = X
    // Data columns beyond the right edge of the body are not output (room for the footer columns is kept)
    const right = ctx.pages[pageIndex].getWidth() - mm(ctx.design.page.margin.right) + 0.01
    const footW = footer ? unitSize(footer) : 0
    for (const u of [header, ...body, footer]) {
      if (!u) continue
      if (u.kind === 'body' && x + unitSize(u) + footW > right) continue
      place(pageIndex, u, x, Y)
      x += unitSize(u)
    }
    finish()
    return { pageIndex, bottom: Y + fieldTotal }
  }

  let y = Y
  const units = [header, ...body, footer].filter((u): u is Unit => !!u)
  units.forEach((u, i) => {
    const h = unitSize(u)
    // To avoid a page break right after the header, the header is checked together with the first data row
    const need = u.kind === 'header' && units[i + 1] ? h + unitSize(units[i + 1]) : h
    if (paginate && y + need > ctx.bodyBottom + 0.01 && y > ctx.bodyTop(pageIndex) + 0.01) {
      finish()
      if (pageIndex === ctx.pages.length - 1) ctx.newPage()
      pageIndex++
      y = ctx.bodyTop(pageIndex)
      if (t.repeatHeader && header && u.kind !== 'header') {
        place(pageIndex, header, X, y)
        y += unitSize(header)
      }
    }
    place(pageIndex, u, X, y)
    y += h
  })
  finish()
  return { pageIndex, bottom: y }
}

/* ---------- Background PDF ---------- */

/** Data URL of a PDF → bytes */
export function pdfDataUrlBytes(src: string | undefined): Uint8Array | null {
  const m = /^data:application\/pdf;base64,(.*)$/is.exec((src ?? '').trim())
  if (!m) return null
  const bin = atob(m[1].replace(/\s+/g, ''))
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return bytes
}

/** Draw a page of the background PDF under each output page (stretched to the page size) */
async function placeBackground(ctx: Ctx, bg: TemplateDesign['page']['background'], w: number, h: number) {
  const bytes = pdfDataUrlBytes(bg?.src)
  if (!bg || !bytes) return
  let src: PDFDocument
  try {
    src = await PDFDocument.load(bytes, { ignoreEncryption: true })
  } catch {
    return // Broken PDFs are not drawn
  }
  const total = src.getPageCount()
  if (!total) return
  const first = Math.max(1, Math.floor(bg.page ?? 1))
  const apply = bg.apply ?? 'all'
  const count = apply === 'first' ? 1 : ctx.pages.length
  const index = (i: number) => Math.min(total, apply === 'sequence' ? first + i : first) - 1
  const wanted = [...new Set(Array.from({ length: count }, (_, i) => index(i)))]
  const embedded = await ctx.doc.embedPdf(src, wanted)
  const byIndex = new Map(wanted.map((n, i) => [n, embedded[i]]))
  for (let i = 0; i < count; i++) {
    const page = byIndex.get(index(i))!
    queue(ctx, -1, () => ctx.pages[i].drawPage(page, { x: 0, y: 0, width: w, height: h }))
  }
}

/* ---------- Sections ---------- */

/** Layout is decided top to bottom (stacking order is the order of the parts array = z) */
function byPosition(parts: Part[]) {
  return parts.map((p, z) => ({ p, z })).sort((a, b) => a.p.y - b.p.y || a.p.x - b.p.x)
}

/** Header / footer (fixed position, no page breaks) */
function placeFixedSection(ctx: Ctx, s: Section, zBase: number, pageIndex: number, top: number) {
  const left = mm(ctx.design.page.margin.left)
  for (const { p, z } of byPosition(s.parts)) {
    const X = left + mm(p.x)
    const Y = top + mm(p.y)
    if (p.type === 'table') placeTable(ctx, zBase + z, pageIndex, p, X, Y, false)
    else placeSimplePart(ctx, zBase + z, pageIndex, p, X, Y)
  }
}

interface Anchor {
  /** Applies to parts at or after this position (design y, mm) */
  from: number
  pageIndex: number
  /** Page y (pt) that corresponds to the top of the section */
  base: number
}

/**
 * Flow a content section.
 * Parts below a table are pushed down by as much as the table grows; a new page is started when they do not fit.
 */
function flowContent(ctx: Ctx, s: Section, zBase: number, cursor: { pageIndex: number; y: number }) {
  const left = mm(ctx.design.page.margin.left)
  if (s.pageBreakBefore && cursor.y > ctx.bodyTop(cursor.pageIndex) + 0.01) {
    if (cursor.pageIndex === ctx.pages.length - 1) ctx.newPage()
    cursor = { pageIndex: cursor.pageIndex + 1, y: ctx.bodyTop(cursor.pageIndex + 1) }
  }
  const anchors: Anchor[] = [{ from: -Infinity, pageIndex: cursor.pageIndex, base: cursor.y }]
  for (const { p, z } of byPosition(s.parts)) {
    let a = anchors.filter((x) => x.from <= p.y + 1e-6).at(-1)!
    let Y = a.base + mm(p.y)
    if (p.type !== 'table' && Y + mm(p.h) > ctx.bodyBottom + 0.01 && Y > ctx.bodyTop(a.pageIndex) + 0.01) {
      // A part that does not fit goes to the next page, and the following parts shift with it
      if (a.pageIndex === ctx.pages.length - 1) ctx.newPage()
      a = { from: p.y, pageIndex: a.pageIndex + 1, base: ctx.bodyTop(a.pageIndex + 1) - mm(p.y) }
      anchors.push(a)
      Y = a.base + mm(p.y)
    }
    const X = left + mm(p.x)
    if (p.type === 'table') {
      const res = placeTable(ctx, zBase + z, a.pageIndex, p, X, Y, true)
      anchors.push({ from: p.y + p.h, pageIndex: res.pageIndex, base: res.bottom - mm(p.y + p.h) })
    } else placeSimplePart(ctx, zBase + z, a.pageIndex, p, X, Y)
  }
  const last = anchors.reduce((m, x) => (x.pageIndex > m.pageIndex || (x.pageIndex === m.pageIndex && x.base > m.base) ? x : m))
  return { pageIndex: last.pageIndex, y: Math.min(last.base + mm(s.height), ctx.bodyBottom) }
}

/** Font family / weight combinations used by the template */
function usedFonts(d: TemplateDesign): Set<string> {
  const out = new Set<string>()
  const def = d.defaults.font
  const visit = (o: unknown, inherited: FontDef) => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) return o.forEach((x) => visit(x, inherited))
    const rec = o as Record<string, unknown>
    const f = rec.font as FontDef | undefined
    const cur = f ? { ...inherited, ...Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)) } : inherited
    out.add(`${familyKey(cur)}:${cur.bold ? 'bold' : 'regular'}`)
    for (const v of Object.values(rec)) if (v && typeof v === 'object' && v !== f) visit(v, cur)
  }
  out.add(`${familyKey(def)}:${def.bold ? 'bold' : 'regular'}`)
  // Styles of table bands (bold headings, etc.) inherit in complex ways, so prepare both weights
  for (const s of d.sections) visit(s.parts, def)
  for (const k of [...out]) {
    const fam = k.slice(0, k.lastIndexOf(':'))
    out.add(`${fam}:bold`)
    out.add(`${fam}:regular`)
  }
  return out
}

/** Font families used by the template (gothic / mincho / system font names) */
export function usedFontFamilies(d: TemplateDesign): string[] {
  return [...new Set([...usedFonts(d)].map((k) => k.slice(0, k.lastIndexOf(':'))))]
}

export const PDF_VERSIONS: PdfVersion[] = ['1.3', '1.4', '1.5', '1.6', '1.7', '2.0']

/** Create a PDF from a template and data */
export async function renderPdf(design: TemplateDesign, data: Record<string, unknown> = {}, options: RenderOptions = {}): Promise<Uint8Array> {
  // Resolve attached line ends (e.g. when the JSON was edited by hand)
  design = { ...design, sections: design.sections.map((s) => ({ ...s, parts: syncLines(s.parts.map((p) => (p.type === 'line' ? normalizeLine(p) : p))) })) }
  const doc = await PDFDocument.create()
  doc.registerFontkit(fontkit)
  const version = options.pdfVersion ?? design.output?.pdfVersion ?? '1.7'
  const [major, minor] = version.split('.').map(Number)
  doc.setTitle(options.title ?? design.name)
  doc.setCreator('pdfjs-template')
  const embed = { ...design.output?.embedFonts, ...options.embedFonts }
  const fonts = new Fonts(doc, options.fonts ?? {}, options.subsetFonts ?? false, (f) => embed[f] !== false)
  await fonts.prepare(usedFonts(design))

  const { width, height } = pageSizeMm(design.page)
  const m = design.page.margin
  const header = design.sections.find((s) => s.kind === 'header')
  const footer = design.sections.find((s) => s.kind === 'footer')
  const contents = design.sections.filter((s) => s.kind === 'content')
  const headerOn = design.page.headerOn
  const footerOn = design.page.footerOn
  const headerShown = (i: number) =>
    !!header && (headerOn === 'all' || (headerOn === 'first' && i === 0) || (headerOn === 'notFirst' && i > 0))

  const ctx: Ctx = {
    doc,
    fonts,
    design,
    data,
    now: options.now ?? new Date(),
    pages: [],
    bodyTop: (i) => mm(m.top + (headerShown(i) ? header!.height : 0)),
    bodyBottom: mm(height - m.bottom - (footer && footerOn !== 'none' ? footer.height : 0)),
    newPage: () => {
      ctx.pages.push(doc.addPage([mm(width), mm(height)]))
      return ctx.pages.length - 1
    },
    ops: [],
    images: new Map(),
  }
  ctx.newPage()

  // 1. Layout (decides page breaks and push-downs)
  const Z = 100000
  let cursor = { pageIndex: 0, y: ctx.bodyTop(0) }
  contents.forEach((s, i) => (cursor = flowContent(ctx, s, (i + 1) * Z, cursor)))
  const n = ctx.pages.length
  ctx.pages.forEach((_, i) => {
    if (header && headerShown(i)) placeFixedSection(ctx, header, 0, i, mm(m.top))
    const showFooter =
      footerOn === 'all' || (footerOn === 'last' && i === n - 1) || (footerOn === 'notLast' && i < n - 1)
    if (footer && showFooter) placeFixedSection(ctx, footer, (contents.length + 1) * Z, i, mm(height - m.bottom - footer.height))
  })

  // 2. Embed images (and the background PDF) and draw in stacking order
  await placeBackground(ctx, design.page.background, mm(width), mm(height))
  await embedImages(ctx)
  ctx.ops.sort((a, b) => a.z - b.z || a.seq - b.seq).forEach((o) => o.run())
  // Object streams require PDF 1.5
  const bytes = await doc.save({ useObjectStreams: major > 1 || minor >= 5 })
  // pdf-lib always writes the header as %PDF-1.7, so rewrite it in place with the same length
  const head = `%PDF-${major}.${minor}`
  if (head.length === 8) for (let i = 0; i < 8; i++) bytes[i] = head.charCodeAt(i)
  return bytes
}
