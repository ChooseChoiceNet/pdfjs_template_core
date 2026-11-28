/** Value formatting and `{{variable}}` substitution (UI independent) */

const ERAS: { name: string; abbr: string; start: [number, number, number] }[] = [
  { name: '令和', abbr: 'R', start: [2019, 5, 1] },
  { name: '平成', abbr: 'H', start: [1989, 1, 8] },
  { name: '昭和', abbr: 'S', start: [1926, 12, 25] },
  { name: '大正', abbr: 'T', start: [1912, 7, 30] },
  { name: '明治', abbr: 'M', start: [1868, 1, 25] },
]
const WEEK = ['日', '月', '火', '水', '木', '金', '土']

const pad = (n: number, len = 2) => String(n).padStart(len, '0')

export function toDate(v: unknown): Date | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v
  if (typeof v === 'number') return new Date(v)
  if (typeof v === 'string' && v.trim()) {
    const s = v.trim()
    // Treat 2026/11/28 and 2026-11-28 as local dates
    const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/.exec(s)
    if (m) return new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0))
    const d = new Date(s)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

function eraOf(d: Date) {
  for (const e of ERAS) {
    const start = new Date(e.start[0], e.start[1] - 1, e.start[2])
    if (d >= start) return { ...e, year: d.getFullYear() - e.start[0] + 1 }
  }
  return { name: '', abbr: '', year: d.getFullYear() }
}

const DATE_TOKEN = /"[^"]*"|'[^']*'|yyyy|yy|MM|M|dddd|ddd|dd|d|HH|H|hh|h|mm|m|ss|s|gg|g|ee|e|tt/g

/** yyyy/MM/dd HH:mm:ss, ddd (short weekday), dddd (weekday), gg (era, e.g. 令和), g (R), ee / e (era year), tt (午前 / 午後) */
export function formatDate(d: Date, fmt: string): string {
  return fmt.replace(DATE_TOKEN, (t) => {
    switch (t) {
      case 'yyyy': return String(d.getFullYear())
      case 'yy': return pad(d.getFullYear() % 100)
      case 'MM': return pad(d.getMonth() + 1)
      case 'M': return String(d.getMonth() + 1)
      case 'dddd': return WEEK[d.getDay()] + '曜日'
      case 'ddd': return WEEK[d.getDay()]
      case 'dd': return pad(d.getDate())
      case 'd': return String(d.getDate())
      case 'HH': return pad(d.getHours())
      case 'H': return String(d.getHours())
      case 'hh': return pad(d.getHours() % 12 || 12)
      case 'h': return String(d.getHours() % 12 || 12)
      case 'mm': return pad(d.getMinutes())
      case 'm': return String(d.getMinutes())
      case 'ss': return pad(d.getSeconds())
      case 's': return String(d.getSeconds())
      case 'gg': return eraOf(d).name
      case 'g': return eraOf(d).abbr
      case 'ee': return pad(eraOf(d).year)
      case 'e': return String(eraOf(d).year)
      case 'tt': return d.getHours() < 12 ? '午前' : '午後'
      default: return t.slice(1, -1)
    }
  })
}

const NUMBER_PATTERN = /[#0][#0,]*(?:\.[#0]+)?/

function toNumber(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null
  if (typeof v === 'string' && v.trim() && !Number.isNaN(Number(v.replace(/,/g, '')))) return Number(v.replace(/,/g, ''))
  return null
}

/** #,##0 / #,##0.00 / ¥#,##0 / #,##0円 / 0.0%, etc. */
export function formatNumber(n: number, fmt: string): string {
  const m = NUMBER_PATTERN.exec(fmt)
  if (!m) return String(n)
  const pat = m[0]
  const decimals = (pat.split('.')[1] ?? '').length
  const value = fmt.includes('%') ? n * 100 : n
  let s = Math.abs(value).toFixed(decimals)
  if (pat.includes(',')) {
    const [i, f] = s.split('.')
    s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (f ? '.' + f : '')
  }
  const out = fmt.slice(0, m.index) + s + fmt.slice(m.index + pat.length)
  return value < 0 ? '-' + out : out
}

export function formatValue(v: unknown, fmt?: string): string {
  if (v === undefined || v === null) return ''
  if (!fmt) return v instanceof Date ? formatDate(v, 'yyyy/MM/dd') : String(v)
  if (/[#0]/.test(fmt)) {
    const n = toNumber(v)
    if (n !== null) return formatNumber(n, fmt)
  }
  const d = toDate(v)
  if (d && /[yMdHhms]/.test(fmt)) return formatDate(d, fmt)
  return String(v)
}

export function getPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj
  for (const key of path.split('.')) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return undefined
    cur = (cur as Record<string, unknown>)[key]
  }
  return cur
}

export interface FillContext {
  data: Record<string, unknown>
  /** Table data row */
  row?: Record<string, unknown>
  rowIndex?: number
  /** Rows to aggregate (table footer) */
  rows?: Record<string, unknown>[]
  page?: number
  pages?: number
  now?: Date
}

/** Regular expression for `{{ key }}` / `{{ key | format }}` */
export const PLACEHOLDER = /\{\{\s*([^}|]+?)\s*(?:\|\s*([^}]*?)\s*)?\}\}/g
export const AGGREGATE = /^(sum|avg|count|max|min)(?::(.+))?$/

/** Reserved words: _page (page number) / _pages (page count) / _no (row number) / _now (now) / sum:field avg: max: min: count */
export function resolveKey(key: string, ctx: FillContext): unknown {
  switch (key) {
    case '_page': return ctx.page ?? 1
    case '_pages': return ctx.pages ?? 1
    case '_no': return ctx.rowIndex === undefined ? '' : ctx.rowIndex + 1
    case '_now': return ctx.now ?? new Date()
  }
  const agg = AGGREGATE.exec(key)
  if (agg) {
    const rows = ctx.rows ?? []
    const [, op, field] = agg
    if (op === 'count') return rows.length
    const nums = rows.map((r) => toNumber(getPath(r, field ?? ''))).filter((n): n is number => n !== null)
    if (!nums.length) return op === 'sum' ? 0 : ''
    if (op === 'sum') return nums.reduce((a, b) => a + b, 0)
    if (op === 'avg') return nums.reduce((a, b) => a + b, 0) / nums.length
    if (op === 'max') return Math.max(...nums)
    return Math.min(...nums)
  }
  if (ctx.row) {
    const v = getPath(ctx.row, key)
    if (v !== undefined) return v
  }
  return getPath(ctx.data, key)
}

export function fillText(tpl: string, ctx: FillContext): string {
  if (!tpl) return ''
  return tpl.replace(PLACEHOLDER, (_, key: string, fmt?: string) => formatValue(resolveKey(key, ctx), fmt))
}
