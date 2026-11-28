# API reference

**English** | [日本語](../ja/api.md) ・ [Documentation index](./README.md)

APIs exported by `@pdfjs-template/core`. For the data types, see [Template file](./template-format.md).

- [PdfTemplate class](#pdftemplate-class)
- [Generating PDFs](#generating-pdfs)
- [Load, save and variables](#load-save-and-variables)
- [Creating templates](#creating-templates)
- [Lines](#lines)
- [Tables](#tables)
- [Formatting and substitution](#formatting-and-substitution)
- [Shapes](#shapes)
- [Font files](#font-files)
- [Constants](#constants)

## PdfTemplate class

A class that loads a template file, sets variable values and creates PDFs.

```ts
import { PdfTemplate } from '@pdfjs-template/core'

const t = PdfTemplate.parse(json)
t.setValues({ name: 'Taro Yamada' })
const pdf = await t.toPdf({ fonts })
```

| Member | Description |
| --- | --- |
| `static parse(src: string \| object): PdfTemplate` | Load from a JSON string or object. Throws `TemplateFormatError` for an invalid format |
| `new PdfTemplate(design: TemplateDesign)` | Create from a template object (it is cloned and its variables are re-detected) |
| `readonly design: TemplateDesign` | The template |
| `name: string` | Template name |
| `variables: readonly VariableDef[]` | Variable definitions (name, type, label, value) |
| `variableNames: string[]` | Variable names |
| `getValue(name): unknown` | Get a value |
| `setValue(name, value, strict = true): this` | Set a value. With `strict`, unknown names throw (with `false` they are added) |
| `setValues(values, strict = false): this` | Set several values. Unknown names are added by default |
| `clearValues(): this` | Clear all values |
| `values: Record<string, unknown>` | Current values (unset variables are not included) |
| `dummy: Record<string, unknown>` | Dummy data for previews (missing values are generated) |
| `toPdf(options?): Promise<Uint8Array>` | Create a PDF (see below) |
| `toJSON(pretty = true): string` | Serialize to a template file (JSON string) |

### `toPdf(options)`

In addition to `RenderOptions`:

| Option | Type | Description |
| --- | --- | --- |
| `data` | `Record<string, unknown>` | Values used for this call only. Take precedence over the template's values |
| `useDummy` | `boolean` | Fill variables that have no value with dummy data |

Precedence: `data` → values (`setValue`) → dummy data (with `useDummy`).

## Generating PDFs

### `renderPdf(design, data?, options?): Promise<Uint8Array>`

Create a PDF from a template and data. This is what `PdfTemplate.toPdf` uses.

```ts
import { parseDesign, renderPdf } from '@pdfjs-template/core'

const pdf = await renderPdf(parseDesign(json), { name: 'Taro Yamada' }, { fonts, pdfVersion: '1.7' })
```

`RenderOptions`:

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `fonts` | `FontSet` | `{}` | Fonts to use (below). Without them only Latin characters can be drawn (standard fonts) |
| `now` | `Date` | now | Date/time for date parts whose variable is empty, and the value of `{{_now}}` |
| `subsetFonts` | `boolean` | `false` | Subset fonts. Disabled by default because pdf-lib's subsetting can drop CJK glyphs |
| `title` | `string` | template name | PDF title (document properties) |
| `pdfVersion` | `PdfVersion` | template's `output.pdfVersion` → `'1.7'` | `'1.3'`–`'2.0'` |
| `embedFonts` | `Record<string, boolean>` | template's `output.embedFonts` | Whether to embed each family. `false` references the font by name only |

`FontSet`:

| Key | Description |
| --- | --- |
| `gothic` / `gothicBold` | Gothic (`family: 'gothic'`), regular / bold |
| `mincho` / `minchoBold` | Mincho (`family: 'mincho'`), regular / bold |
| `custom` | `{ [family]: { regular?, bold? } }`, e.g. system fonts |

Values are TrueType / OpenType bytes (`ArrayBuffer` / `Uint8Array`). For a TTC the first face is used. Without a bold font, bold is simulated by overprinting. See [Fonts and PDF output](./fonts-and-output.md).

### `usedFontFamilies(design): string[]`

Return the font families used by the template (`gothic` / `mincho` / system font names), so that only the needed fonts are loaded before output.

### `familyKey(font?: FontDef): string`

Return the family key of a font definition (`'gothic'` when unspecified).

## Load, save and variables

| Function | Description |
| --- | --- |
| `parseDesign(src: string \| object): TemplateDesign` | Validate JSON and fill in defaults. Legacy lines are converted. Throws `TemplateFormatError` when invalid |
| `stringifyDesign(design, pretty = true): string` | Serialize to a JSON string |
| `detectVariables(design): VariableDef[]` | Detect variables from the parts, keeping existing definitions (type, label, value) |
| `createDummyData(design, rows = 5): Record<string, unknown>` | Create dummy data from the variables (existing dummy values are kept; images are not generated) |
| `valuesOf(design): Record<string, unknown>` | Turn the variables' values into a data object |
| `class TemplateFormatError extends Error` | Template format error |

A variable's type follows from where it is used:

| Type | Source |
| --- | --- |
| `array` | A table's `dataVar`. `fields` lists the column fields and aggregate targets |
| `image` | An image part's `variable` |
| `date` | A date part's `variable` |
| `string` | `{{variable}}` in texts (a user's choice of `number` / `date` is kept) |

## Creating templates

| Function | Description |
| --- | --- |
| `createEmptyDesign(name?): TemplateDesign` | An empty template (A4 portrait; margins 12 mm top/bottom, 15 mm left/right) |
| `createSampleDesign(locale?): TemplateDesign` | Sample invoice (`locale`: `'ja'` / `'en'`, default `'ja'`) |
| `createSection(kind): Section` | Create a section (`header` / `content` / `footer`) |
| `createPart(type, locale?): Part` | Create a part with defaults (`locale` picks the language of default texts; default `'ja'`) |
| `createTable(locale?): TablePart` | The default table |
| `defaultPage(): PageSettings` | Default page settings |
| `pageSizeMm(page): { width, height }` | Paper width / height (mm, orientation applied) |
| `movePart(part, x, y)` | Move a part (both ends of a line move too) |
| `mergeStyle(...styles): BoxStyle` | Merge styles (later wins; `font` is merged per property) |
| `newId(prefix?): string` | Create an ID |
| `line(width?, style?, color?): LineDef` | Create a line definition |

## Lines

| Function | Description |
| --- | --- |
| `createLine(x1, y1, x2, y2, line?): LinePart` | Create a line between two points |
| `lineBox(start, end): { x, y, w, h }` | Bounding box of both ends |
| `normalizeLine(part): LinePart` | Convert the legacy `direction` to `start` / `end` and update the box |
| `anchorPoint(rect, anchor): { x, y }` | Connection point on a part (`tl` / `t` / `tr` / `r` / `br` / `b` / `bl` / `l` / `c`) |
| `syncLines(parts): Part[]` | Move attached ends to their targets (detach when the target is gone) |
| `lineVector(part): { length, angle }` | Length (mm) and angle (degrees; right = 0, counterclockwise is positive) |
| `setLineVector(part, length, angle): LinePart` | Set the end point from the length and angle, keeping the start |

## Tables

| Function | Description |
| --- | --- |
| `normalizeTable(table): TablePart` | Match the number of header / footer cells to the number of columns |
| `tableDesignSize(table, rows?): { w, h }` | Design size (mm) |
| `layoutBand(lines, fieldCount): GridCell[]` | List the cells to draw, taking spans into account |

## Formatting and substitution

See [Variables and formats](./variables.md).

| Function | Description |
| --- | --- |
| `fillText(template, ctx): string` | Replace `{{variables}}` with values |
| `resolveKey(key, ctx): unknown` | Resolve a variable name, reserved word or aggregate |
| `formatValue(value, format?): string` | Format a value |
| `formatDate(date, format): string` | Date format |
| `formatNumber(n, format): string` | Number format |
| `toDate(value): Date \| null` | Interpret as a date (`2026/11/28` etc. are local dates) |
| `getPath(obj, 'a.b.c'): unknown` | Read a dotted path |
| `PLACEHOLDER` / `AGGREGATE` | Regular expressions for `{{…}}` and aggregates |

`FillContext`: `{ data, row?, rowIndex?, rows?, page?, pages?, now? }`.

## Shapes

| Function | Description |
| --- | --- |
| `shapePath(kind, w, h, r?): string` | SVG path of a shape (origin top-left, y downward). The designer and the PDF use the same path |
| `shapeTextBox(kind, w, h)` | Area inside the shape where text is placed |
| `arrowHead(kind, tip, from, width, unit?)` | SVG path of a line end (arrowhead, etc.). Shortening the line by `cut` keeps it from sticking out of the tip |
| `SHAPE_LABELS` | Shape display names |

## Font files

| Function | Description |
| --- | --- |
| `readFontFaces(read: ByteReader): Promise<FontFace[]>` | Read the faces (family, style, PostScript name, Japanese name, weight). Reads only the needed parts |
| `bytesReader(bytes): ByteReader` | Reader for a font in memory |
| `extractFont(bytes, which = 0): Promise<Uint8Array>` | Extract a face (index or PostScript name) from a TTC as a standalone font |
| `isCollection(bytes): boolean` | Whether the bytes are a TTC |
| `pickFace(faces, bold)` | Pick the regular / bold face |

`ByteReader` is `(offset, length) => Promise<Uint8Array>`. In Node.js you can pass a function that reads part of a file through a file handle:

```ts
import { open } from 'node:fs/promises'
import { readFontFaces } from '@pdfjs-template/core'

const h = await open('/System/Library/Fonts/ヒラギノ角ゴシック W3.ttc')
const faces = await readFontFaces(async (o, l) => {
  const b = Buffer.alloc(l)
  const { bytesRead } = await h.read(b, 0, l, o)
  return new Uint8Array(b.buffer, b.byteOffset, bytesRead)
})
await h.close()
```

## Constants

| Constant | Value |
| --- | --- |
| `TEMPLATE_FORMAT` | `'pdfjs-template'` |
| `TEMPLATE_VERSION` | `1` |
| `TEMPLATE_EXTENSION` | `'.pdfjs'` |
| `TEMPLATE_MIME` | `'application/json'` |
| `MM_TO_PT` | `72 / 25.4` |
| `PAGE_SIZES` | Paper sizes (mm) |
| `PDF_VERSIONS` | `['1.3', '1.4', '1.5', '1.6', '1.7', '2.0']` |
| `PART_LABELS` / `SECTION_LABELS` / `ANCHOR_LABELS` / `ARROW_LABELS` / `SHAPE_LABELS` | Display names (Japanese) |
| `PART_LABELS_EN` / `SECTION_LABELS_EN` / `ANCHOR_LABELS_EN` / `ARROW_LABELS_EN` / `SHAPE_LABELS_EN` | Display names (English) |
| `labels(locale?): TemplateLabels` | All display names for a locale (`'ja'` / `'en'`, default `'ja'`): `part` / `section` / `shape` / `anchor` / `arrow` |
| `defaultTemplateName(locale?)` | Name of a new template (`新しいテンプレート` / `New template`) |
