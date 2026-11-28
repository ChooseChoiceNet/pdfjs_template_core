# @pdfjs-template/core

**English** | [日本語](./README.md)

A TypeScript library that generates PDFs from a JSON template file (`.pdfjs`) and variable values.
It has no UI dependencies, so it runs in browsers, Node.js and VS Code extensions alike.

- Parts for business documents: label, title, date/time, address, phone number, recipient, table, line, image and shape
- Tables support multi-line headers / footers, merged cells, aggregates (sum, average, …) and a vertical layout (headings on the left), and break pages automatically as data grows
- Substitution with `{{variable}}` / `{{variable|format}}`, with number and date formats (including the Japanese era calendar)
- Japanese fonts (TrueType / OpenType / TTC) can be embedded, or referenced by name without embedding
- Selectable PDF version (1.3–2.0)

To create templates with a GUI, use [`@pdfjs-template/designer`](../pdfjs-template-designer); in VS Code / Cursor, use the [PDF Template Designer extension](../pdfjs-template-vscode).

## Installation

```bash
npm install @pdfjs-template/core pdf-lib @pdf-lib/fontkit
```

`pdf-lib` and `@pdf-lib/fontkit` are peer dependencies (both MIT).

## Usage

```ts
import { PdfTemplate } from '@pdfjs-template/core'

// Load a .pdfjs (JSON) file
const t = PdfTemplate.parse(await file.text())

// Variables
console.log(t.variables) // [{ name: 'name', type: 'string', ... }, { name: 'items', type: 'array', fields: [...] }]

// Set values
t.setValue('name', 'Taro Yamada') // unknown variable names throw
  .setValues({
    issueDate: '2026-11-28',
    items: [{ name: 'Apple', qty: 2, price: 150, amount: 300 }],
  })

// Create a PDF (fonts are required for Japanese text)
const pdf: Uint8Array = await t.toPdf({
  fonts: { gothic: gothicTtf, gothicBold: gothicBoldTtf, mincho: minchoTtf },
})

// Save as a template that contains the values
const json: string = t.toJSON()
```

Functional APIs are also available: `renderPdf(design, data, options)`, `parseDesign(json)`, `detectVariables(design)` and more.

## Documentation

| Document | Contents |
| --- | --- |
| [API reference](./docs/en/api.md) | `PdfTemplate`, `renderPdf`, model operations, font utilities, … |
| [Template file (.pdfjs)](./docs/en/template-format.md) | JSON structure and every field of sections, parts, tables, lines and styles |
| [Variables and formats](./docs/en/variables.md) | `{{variable}}` syntax, number / date formats, reserved words, aggregates |
| [Fonts and PDF output](./docs/en/fonts-and-output.md) | Font selection and embedding, PDF versions, layout rules |

## Requirements

- Browsers supporting ES2022 or later / Node.js 18 or later
- The package publishes its TypeScript sources (`src/index.ts`) as is. Use it through a bundler (Vite, webpack, esbuild, …) or a runtime that handles TypeScript.

## License

[Apache License 2.0](./LICENSE)
