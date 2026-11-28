import { createDummyData, detectVariables, parseDesign, stringifyDesign, valuesOf } from './model'
import { renderPdf } from './render'
import type { RenderOptions, TemplateDesign, VariableDef } from './types'

/**
 * Class for working with a template file (.pdfjs / JSON).
 *
 * ```ts
 * const t = PdfTemplate.parse(await file.text())
 * t.setValue('name', '山田 太郎').setValues({ items: [{ name: 'りんご', qty: 2 }] })
 * const pdf = await t.toPdf({ fonts: { gothic: fontBytes } })
 * const json = t.toJSON() // save as a template that contains the values
 * ```
 */
export class PdfTemplate {
  readonly design: TemplateDesign

  constructor(design: TemplateDesign) {
    this.design = structuredClone(design)
    this.design.variables = detectVariables(this.design)
  }

  /** Load from a JSON string / object */
  static parse(src: string | unknown): PdfTemplate {
    return new PdfTemplate(parseDesign(src))
  }

  get name(): string {
    return this.design.name
  }

  /** Variable definitions (name, type, label, value) */
  get variables(): readonly VariableDef[] {
    return this.design.variables
  }

  /** Variable names */
  get variableNames(): string[] {
    return this.design.variables.map((v) => v.name)
  }

  getValue(name: string): unknown {
    return this.design.variables.find((v) => v.name === name)?.value
  }

  /** Set a variable's value. Unknown names throw (or are added when strict = false) */
  setValue(name: string, value: unknown, strict = true): this {
    const v = this.design.variables.find((x) => x.name === name)
    if (v) v.value = value
    else if (strict) throw new Error(`テンプレートに変数「${name}」はありません`)
    else this.design.variables.push({ name, type: Array.isArray(value) ? 'array' : typeof value === 'number' ? 'number' : 'string', value })
    return this
  }

  setValues(values: Record<string, unknown>, strict = false): this {
    for (const [k, v] of Object.entries(values)) this.setValue(k, v, strict)
    return this
  }

  clearValues(): this {
    for (const v of this.design.variables) delete v.value
    return this
  }

  /** Current values (unset variables are not included) */
  get values(): Record<string, unknown> {
    return valuesOf(this.design)
  }

  /** Dummy data for previews (missing values are generated) */
  get dummy(): Record<string, unknown> {
    return createDummyData(this.design)
  }

  /**
   * Create a PDF. `data` takes precedence over the template's values.
   * With useDummy = true, variables without a value are filled with dummy data.
   */
  async toPdf(options: RenderOptions & { data?: Record<string, unknown>; useDummy?: boolean } = {}): Promise<Uint8Array> {
    const { data, useDummy, ...rest } = options
    const base = useDummy ? this.dummy : {}
    return renderPdf(this.design, { ...base, ...this.values, ...data }, rest)
  }

  /** The template file (JSON string) */
  toJSON(pretty = true): string {
    return stringifyDesign(this.design, pretty)
  }
}
