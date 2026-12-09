# Template file (.pdfjs)

**English** | [日本語](../ja/template-format.md) ・ [Documentation index](./README.md)

A template file is UTF-8 JSON with the extension `.pdfjs` and the MIME type `application/json`.
The type definitions live in [`src/types.ts`](../../src/types.ts).

## Units and coordinates

- Positions and sizes: **mm**
- Font sizes and line widths: **pt** (1 pt = 1/72 inch)
- A part's position is measured from the **top-left of the section** that contains it

## Top level (TemplateDesign)

```jsonc
{
  "format": "pdfjs-template",   // fixed
  "version": 1,                 // format version
  "name": "Invoice",            // template name (also used as the PDF title)
  "page": { … },                // page settings
  "defaults": { "font": { "size": 10, "family": "gothic", "color": "#000000" } },
  "sections": [ … ],            // sections
  "variables": [ … ],           // variable definitions and values
  "dummy": { … },               // dummy data for previews
  "output": { … }               // PDF output settings (optional)
}
```

| Field | Type | Description |
| --- | --- | --- |
| `format` | `"pdfjs-template"` | Format identifier. Anything else fails to load |
| `version` | number | Format version (currently `1`). Newer versions fail to load |
| `name` | string | Template name, independent of the file name |
| `page` | PageSettings | Page settings |
| `defaults.font` | FontDef | Default font |
| `sections` | Section[] | Header (0–1), content (0 or more), footer (0–1) |
| `variables` | VariableDef[] | Variable definitions. Detected automatically from the parts when saving |
| `dummy` | object | Dummy data for previews |
| `output` | OutputSettings | PDF version and font embedding |

## Page settings (PageSettings)

| Field | Type | Description |
| --- | --- | --- |
| `size` | `A3` \| `A4` \| `A5` \| `B4` \| `B5` \| `Letter` \| `Legal` \| `custom` | Paper size (B sizes are JIS) |
| `orientation` | `portrait` \| `landscape` | Orientation |
| `width` / `height` | number (mm) | Size when `size: "custom"` |
| `margin` | `{ top, right, bottom, left }` (mm) | Margins |
| `headerOn` | `all` \| `first` \| `notFirst` \| `none` | Pages that show the header |
| `footerOn` | `all` \| `last` \| `notLast` \| `none` | Pages that show the footer |
| `background` | `PageBackground` (optional) | Background PDF (below) |

### Background PDF (PageBackground)

A page of an existing PDF (such as a pre-printed form) is drawn under the parts of each page, stretched to the paper size. The JavaScript renderer uses pdf-lib's `embedPdf`; the PHP renderer ([tcpdf-template](https://github.com/ChooseChoiceNet/tcpdf_template_core)) reads the same settings with FPDI.

| Field | Type | Description |
| --- | --- | --- |
| `src` | `string` | The PDF as a data URL (`data:application/pdf;base64,…`). Empty = use `fileName` (PHP only: read from the template's folder) |
| `fileName` | `string` | Original file name (for display) |
| `page` | `number` | Page of the background PDF used for the first output page (1-based, default 1) |
| `apply` | `all` \| `first` \| `sequence` | `all` = the same page on every page / `first` = first page only / `sequence` = output page n uses page `page + n − 1` (the last page repeats) |

## Sections (Section)

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | ID |
| `kind` | `header` \| `content` \| `footer` | Kind |
| `height` | number (mm) | Height |
| `parts` | Part[] | Parts. **The array order is the stacking order** (later parts are drawn on top) |
| `pageBreakBefore` | boolean | Content only: start a new page before this section |

For the layout rules, see [Fonts and PDF output](./fonts-and-output.md#layout-rules).

## Common part fields (PartBase)

| Field | Type | Description |
| --- | --- | --- |
| `id` | string | ID (also the target of line connections) |
| `type` | string | Part type |
| `x` / `y` | number (mm) | Position from the top-left of the section |
| `w` / `h` | number (mm) | Size |
| `style` | BoxStyle | Style |

## Part types

Every text field accepts `{{variables}}` ([Variables and formats](./variables.md)).

### `label` / `title`

| Field | Description |
| --- | --- |
| `text` | Text (may contain line breaks) |

### `datetime`

| Field | Description |
| --- | --- |
| `variable` | Variable that receives the value. Empty = the date/time at output (`RenderOptions.now`) |
| `format` | Date format (e.g. `yyyy/MM/dd`) |
| `prefix` | Text placed before the date |

### `address`

| Field | Description |
| --- | --- |
| `postal` | Postal code |
| `postalMark` | Prefix the Japanese postal mark `〒` |
| `address` | Address (may contain line breaks) |

### `phone`

| Field | Description |
| --- | --- |
| `tel` / `fax` | Numbers. Empty entries are omitted |
| `telLabel` / `faxLabel` | Labels (e.g. `TEL`) |
| `layout` | `inline` (side by side) / `stack` (one per line) |

### `recipient`

| Field | Description |
| --- | --- |
| `company` / `department` / `name` | Company, department, name. Empty lines are collapsed |
| `honorific` | Japanese honorific (様, 御中, 殿, …) |

### `image`

| Field | Description |
| --- | --- |
| `src` | PNG / JPEG data URL. Empty = use only the variable's value |
| `fileName` | Original file name (for display) |
| `variable` | Variable that receives the value (a data URL). Takes precedence over `src` |
| `fit` | `contain` (keep the aspect ratio) / `stretch` (fill the box) |

Alignment uses `style.align` / `style.vAlign`.

### `shape`

| Field | Description |
| --- | --- |
| `shape` | `rect` `roundRect` `ellipse` `triangle` `rightTriangle` `diamond` `parallelogram` `trapezoid` `pentagon` `hexagon` `octagon` `star` `cross` `arrowRight` `arrowLeft` `arrowUp` `arrowDown` `chevron` `balloon` |
| `fill` | Fill color (omitted = transparent) |
| `stroke` | Outline (LineDef) |
| `radius` | Corner radius (mm; `roundRect` / `balloon`) |
| `text` | Text inside the shape |

### `line`

```json
{
  "type": "line",
  "start": { "x": 10, "y": 5, "arrow": "circle" },
  "end": { "x": 60, "y": 20, "arrow": "arrow", "attach": { "partId": "part_abc", "anchor": "l" } },
  "line": { "width": 1, "style": "solid", "color": "#000000" },
  "x": 10, "y": 5, "w": 50, "h": 15, "style": {}
}
```

| Field | Description |
| --- | --- |
| `start` / `end` | End positions (section mm). These are the source of truth; `x` / `y` / `w` / `h` is the computed bounding box |
| `start.arrow` / `end.arrow` | End shape: `none` `arrow` (filled arrowhead) `open` (open arrowhead) `circle` `square` `diamond` |
| `start.attach` / `end.attach` | `{ partId, anchor }`. Attaches to a part in the same section; the end follows when the part moves |
| `line` | Width, style and color (LineDef) |

`anchor`: `tl` (top-left) `t` (top) `tr` (top-right) `r` (right) `br` (bottom-right) `b` (bottom) `bl` (bottom-left) `l` (left) `c` (center).

The legacy `direction` field (`horizontal` / `vertical` / `diagonal` / `diagonal2`) is converted to `start` / `end` when loaded.

### `table`

| Field | Description |
| --- | --- |
| `direction` | `horizontal` (headings on top, data grows downward) / `vertical` (headings on the left, data grows to the right) |
| `dataVar` | Variable that receives the data (an array). Empty with `minRows` 0 = a fixed table of header / footer lines only (the designer shows no sample data row either) |
| `columns` | Fields (columns in a horizontal table) |
| `header` / `footer` | Header / footer lines (several allowed) |
| `rowSize` | Height of a data row (width of a data column in a vertical table), mm |
| `minRows` | Minimum number of rows; padded with empty rows |
| `repeatHeader` | Repeat the header on each new page |
| `outerBorder` / `innerBorder` | Outer / inner borders (LineDef) |
| `headerStyle` / `bodyStyle` / `footerStyle` | Styles per band |
| `stripe` | Background color of even rows |

`columns[]` (TableColumn):

| Field | Description |
| --- | --- |
| `id` | ID |
| `size` | Width (height in a vertical table), mm |
| `field` | Field name read from each data row |
| `format` | Format (e.g. `#,##0`) |
| `text` | Text of the data cell (empty = the field value; e.g. `{{qty}} pcs`) |
| `style` | Style of the data cells |
| `graphic` | Image or shape drawn in the data cells (CellGraphic) |

`header[]` / `footer[]` (TableLine): `{ size, cells: TableCell[] }`. There are as many `cells` as columns.

TableCell:

| Field | Description |
| --- | --- |
| `text` | Text. Footers can use aggregates (`{{sum:amount}}`, …) |
| `colSpan` | Span along the field axis |
| `rowSpan` | Span along the line axis |
| `style` | Cell style (overrides the table borders) |
| `graphic` | Image or shape drawn in the cell |

CellGraphic:

| Field | Description |
| --- | --- |
| `kind` | `image` / `shape` |
| `src` / `variable` / `fit` | Image. In data columns `variable` can also be a row field name (row first, then global) |
| `shape` / `fill` / `stroke` / `radius` | Shape |
| `inset` | Padding inside the cell (mm) |
| `place` | `fill` (default) = the whole cell (inside `inset`) / `box` = set size and position |
| `w` / `h` | `box`: width / height (mm). Limited to the cell inside `inset` |
| `align` / `vAlign` | `box`: position in the cell. `left` / `center` / `right`, `top` / `middle` / `bottom` (default: center) |
| `dx` / `dy` | `box`: offset from that position (mm, right / down are positive) |
| `textPos` | `box`: where the cell's text goes. `over` (default) = on top of the graphic (the whole cell) / `top` / `bottom` / `left` / `right` = the free space on that side of the graphic |
| `gap` | `box`: gap between the graphic and the text (mm, default 1) |

Table borders are drawn once per cell boundary. The line is chosen as follows:

1. If either cell sets a per-side border (`borderTop` etc.), that one is used. If both cells set it, the heavier wins (a double line counts as three times its width)
2. Otherwise the heavier of the cells' `border` and the table's `outerBorder` (the table's outline) / `innerBorder` (inside)

With `box`, an image set to keep its aspect ratio is aligned inside the box by `align` / `vAlign`. The text keeps the cell's style (alignment, padding) and is laid out inside the area chosen by `textPos`.

## Styles (BoxStyle)

| Field | Description |
| --- | --- |
| `font` | FontDef |
| `align` | `left` / `center` / `right` |
| `vAlign` | `top` / `middle` / `bottom` |
| `bg` | Background color (omitted = transparent) |
| `border` | Border (LineDef, all four sides) |
| `borderTop` / `borderRight` / `borderBottom` / `borderLeft` | Per-side border (LineDef). Overrides `border`. `width: 0` means no line |
| `padding` | Inner padding (mm) |

FontDef:

| Field | Description |
| --- | --- |
| `size` | Font size (pt) |
| `family` | `gothic` / `mincho` (bundled) or a system font family name (e.g. `Hiragino Sans`) |
| `bold` / `italic` / `underline` / `strike` | Bold, italic, underline, strikethrough |
| `color` | Text color |

LineDef: `{ width (pt), style: solid | dashed | dotted | double | none, color }`.

Styles are merged in the order `defaults` → part (→ table band → column / cell); later entries win and `font` is merged per property.

## Variables (VariableDef)

| Field | Description |
| --- | --- |
| `name` | Variable name |
| `type` | `string` / `number` / `date` / `image` / `array` |
| `label` | Display name / description |
| `fields` | Field names of an array |
| `value` | Value used for PDF output |

## Output settings (OutputSettings)

| Field | Description |
| --- | --- |
| `pdfVersion` | `1.3` / `1.4` / `1.5` / `1.6` / `1.7` (default) / `2.0` |
| `embedFonts` | `{ [family]: boolean }`. `false` = do not embed (embedded by default) |

## Example

```json
{
  "format": "pdfjs-template",
  "version": 1,
  "name": "Notice",
  "page": {
    "size": "A4", "orientation": "portrait", "width": 210, "height": 297,
    "margin": { "top": 15, "right": 15, "bottom": 15, "left": 15 },
    "headerOn": "all", "footerOn": "all"
  },
  "defaults": { "font": { "size": 10, "family": "gothic", "color": "#000000" } },
  "sections": [
    {
      "id": "s1", "kind": "content", "height": 40,
      "parts": [
        { "id": "p1", "type": "title", "x": 0, "y": 0, "w": 180, "h": 12, "text": "{{title}}",
          "style": { "align": "center", "font": { "size": 18, "bold": true } } },
        { "id": "p2", "type": "label", "x": 0, "y": 16, "w": 180, "h": 20, "text": "Dear {{name}},\n{{message}}", "style": {} }
      ]
    }
  ],
  "variables": [],
  "dummy": { "title": "Notice", "name": "Taro Yamada", "message": "Body text" }
}
```
