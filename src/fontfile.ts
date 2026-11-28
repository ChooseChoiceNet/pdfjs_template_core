/**
 * Small utilities for font files (TrueType / OpenType / TrueType Collection).
 * - Read names (family, style, PostScript name). Only the needed parts are read, so it is fast enough to list system fonts.
 * - Extract one face from a TTC (.ttc) as a standalone font (pdf-lib cannot embed a TTC directly).
 */
import type { FontBytes } from './types'

export interface FontFace {
  /** Index in the TTC (0 for a standalone font) */
  index: number
  /** Family name (English; also usable as a CSS font-family) */
  family: string
  /** Style name (Regular / Bold / W3, etc.) */
  style: string
  postscriptName: string
  fullName: string
  /** Japanese family name (if any) */
  localFamily?: string
  /** OS/2 weight class (100–900) */
  weight?: number
  italic?: boolean
}

/** Reads `length` bytes at `offset` (so that only parts of a file are read) */
export type ByteReader = (offset: number, length: number) => Promise<Uint8Array>

const toU8 = (b: FontBytes) => (b instanceof Uint8Array ? b : new Uint8Array(b))
const u16 = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1]
const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) >>> 0) + ((b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3])
const tagOf = (b: Uint8Array, o: number) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3])

export function isCollection(bytes: FontBytes): boolean {
  const b = toU8(bytes)
  return b.length >= 12 && tagOf(b, 0) === 'ttcf'
}

/** Offsets of each face's table directory */
async function faceOffsets(read: ByteReader): Promise<number[]> {
  const head = await read(0, 12)
  if (tagOf(head, 0) !== 'ttcf') return [0]
  const n = u32(head, 8)
  const list = await read(12, n * 4)
  return Array.from({ length: n }, (_, i) => u32(list, i * 4))
}

interface TableRec {
  tag: string
  checksum: number
  offset: number
  length: number
}

async function tablesAt(read: ByteReader, at: number): Promise<{ version: Uint8Array; tables: TableRec[] }> {
  const head = await read(at, 12)
  const n = u16(head, 4)
  const recs = await read(at + 12, n * 16)
  const tables: TableRec[] = []
  for (let i = 0; i < n; i++) {
    const o = i * 16
    tables.push({ tag: tagOf(recs, o), checksum: u32(recs, o + 4), offset: u32(recs, o + 8), length: u32(recs, o + 12) })
  }
  return { version: head.slice(0, 4), tables }
}

function decodeName(b: Uint8Array, platform: number): string {
  if (platform === 0 || platform === 3) {
    let s = ''
    for (let i = 0; i + 1 < b.length; i += 2) s += String.fromCharCode(u16(b, i))
    return s
  }
  // Mac Roman (reading the ASCII range correctly is enough)
  return String.fromCharCode(...b)
}

function parseNames(b: Uint8Array): Map<string, string> {
  // key = `${nameID}:${lang}`。lang = en / ja / any
  const out = new Map<string, string>()
  const count = u16(b, 2)
  const strOff = u16(b, 4)
  for (let i = 0; i < count; i++) {
    const o = 6 + i * 12
    const platform = u16(b, o)
    const lang = u16(b, o + 4)
    const id = u16(b, o + 6)
    const len = u16(b, o + 8)
    const off = u16(b, o + 10)
    if (![1, 2, 4, 6, 16, 17].includes(id)) continue
    const text = decodeName(b.subarray(strOff + off, strOff + off + len), platform).replace(/\0/g, '').trim()
    if (!text) continue
    const l = (platform === 3 && lang === 0x0409) || (platform === 1 && lang === 0) ? 'en' : (platform === 3 && lang === 0x0411) || (platform === 1 && lang === 11) ? 'ja' : 'any'
    const key = `${id}:${l}`
    // Prefer Windows names
    if (!out.has(key) || platform === 3) out.set(key, text)
    if (!out.has(`${id}:any`)) out.set(`${id}:any`, text)
  }
  return out
}

/** Read the faces (names, etc.) of a font file */
export async function readFontFaces(read: ByteReader): Promise<FontFace[]> {
  const out: FontFace[] = []
  const offsets = await faceOffsets(read)
  for (let index = 0; index < offsets.length; index++) {
    const { tables } = await tablesAt(read, offsets[index])
    const nameRec = tables.find((t) => t.tag === 'name')
    if (!nameRec) continue
    const names = parseNames(await read(nameRec.offset, nameRec.length))
    const pick = (id: number, lang: 'en' | 'ja') => names.get(`${id}:${lang}`) ?? (lang === 'en' ? names.get(`${id}:any`) : undefined)
    const family = pick(16, 'en') ?? pick(1, 'en')
    if (!family) continue
    const style = pick(17, 'en') ?? pick(2, 'en') ?? 'Regular'
    const localFamily = pick(16, 'ja') ?? pick(1, 'ja')
    let weight: number | undefined
    let italic: boolean | undefined
    const os2 = tables.find((t) => t.tag === 'OS/2')
    if (os2 && os2.length >= 64) {
      const b = await read(os2.offset, 64)
      weight = u16(b, 4)
      italic = (u16(b, 62) & 1) === 1
    }
    out.push({
      index,
      family,
      style,
      postscriptName: pick(6, 'en') ?? family.replace(/\s+/g, ''),
      fullName: pick(4, 'en') ?? `${family} ${style}`,
      localFamily: localFamily && localFamily !== family ? localFamily : undefined,
      weight,
      italic: italic || /italic|oblique/i.test(style),
    })
  }
  return out
}

/** Reader for a font in memory */
export function bytesReader(bytes: FontBytes): ByteReader {
  const b = toU8(bytes)
  return async (o, l) => b.subarray(o, o + l)
}

/**
 * Extract one face from a TTC as a standalone font (sfnt). A standalone font is returned as is.
 * which = face index or PostScript name
 */
export async function extractFont(bytes: FontBytes, which: number | string = 0): Promise<Uint8Array> {
  const b = toU8(bytes)
  if (!isCollection(b)) return b
  const read = bytesReader(b)
  let index = typeof which === 'number' ? which : 0
  if (typeof which === 'string') {
    const hit = (await readFontFaces(read)).find((f) => f.postscriptName === which)
    if (hit) index = hit.index
  }
  const offsets = await faceOffsets(read)
  const { version, tables } = await tablesAt(read, offsets[Math.min(index, offsets.length - 1)])
  const n = tables.length
  const headerLen = 12 + n * 16
  let size = headerLen
  for (const t of tables) size += (t.length + 3) & ~3
  const out = new Uint8Array(size)
  const view = new DataView(out.buffer)
  out.set(version, 0)
  const es = Math.floor(Math.log2(n))
  view.setUint16(4, n)
  view.setUint16(6, 2 ** es * 16)
  view.setUint16(8, es)
  view.setUint16(10, n * 16 - 2 ** es * 16)
  let pos = headerLen
  tables.forEach((t, i) => {
    const o = 12 + i * 16
    for (let k = 0; k < 4; k++) out[o + k] = t.tag.charCodeAt(k)
    view.setUint32(o + 4, t.checksum)
    view.setUint32(o + 8, pos)
    view.setUint32(o + 12, t.length)
    out.set(b.subarray(t.offset, t.offset + t.length), pos)
    pos += (t.length + 3) & ~3
  })
  return out
}

/** Pick the regular / bold face from a list of faces */
export function pickFace<T extends Pick<FontFace, 'style' | 'weight' | 'italic'>>(faces: T[], bold: boolean): T | undefined {
  const upright = faces.filter((f) => !f.italic)
  const pool = upright.length ? upright : faces
  const w = (f: T) => f.weight ?? (/bold|black|heavy|W[6-9]/i.test(f.style) ? 700 : /light|thin|W[0-2]/i.test(f.style) ? 300 : 400)
  if (bold) {
    const named = pool.find((f) => /^(bold|w6|w7)$/i.test(f.style))
    if (named) return named
    const heavy = pool.filter((f) => w(f) >= 600).sort((a, b) => w(a) - w(b))
    return heavy[0]
  }
  const named = pool.find((f) => /^(regular|normal|book|roman|plain|w3|w4|medium)$/i.test(f.style))
  if (named) return named
  return [...pool].sort((a, b) => Math.abs(w(a) - 400) - Math.abs(w(b) - 400))[0]
}
