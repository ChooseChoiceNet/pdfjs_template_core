# @pdfjs-template/core

**English** | [日本語](./README.md)

A TypeScript library that generates PDFs from a JSON template file (`.pdfjs`) and variable values.
It has no UI dependencies, so it runs in browsers, Node.js and VS Code extensions alike.

- Parts for business documents: label, title, date/time, address, phone number, recipient, table, line, image and shape
- Tables support multi-line headers / footers, merged cells, aggregates (sum, average, …) and a vertical layout (headings on the left), and break pages automatically as data grows
- Substitution with `{{variable}}` / `{{variable|format}}`, with number and date formats (including the Japanese era calendar)
- Japanese fonts (TrueType / OpenType / TTC) can be embedded, or referenced by name without embedding
- Selectable PDF version (1.3–2.0)

To create templates with a GUI, use [`@pdfjs-template/designer`](https://github.com/ChooseChoiceNet/pdfjs_template_designer); in VS Code / Cursor, use the [PDF Template Designer extension](https://github.com/ChooseChoiceNet/pdfjs_template_designer_extension).

## Related projects

| Repository | Package | Role |
| --- | --- | --- |
| **pdfjs_template_core** (this repository) | `@pdfjs-template/core` | Reads / writes templates (`.pdfjs`) and generates PDFs. A library without UI |
| [pdfjs_template_designer](https://github.com/ChooseChoiceNet/pdfjs_template_designer) | `@pdfjs-template/designer` | React component for building templates with a GUI. Uses core to generate and preview PDFs |
| [pdfjs_template_designer_extension](https://github.com/ChooseChoiceNet/pdfjs_template_designer_extension) | VS Code / Cursor extension | Opening a `.pdfjs` file starts the designer. Uses core to export PDFs |

Dependencies: `core` ← `designer` ← the extension (the extension bundles the designer and core).

## Installation

The package is not published on npm; install it from GitHub (`#v0.1.2` is a tag; use `#main` for the latest).

```bash
npm install github:ChooseChoiceNet/pdfjs_template_core#v0.1.2 pdf-lib @pdf-lib/fontkit
```

You can also install the package file (`.tgz`) from [Releases](https://github.com/ChooseChoiceNet/pdfjs_template_core/releases):

```bash
npm install https://github.com/ChooseChoiceNet/pdfjs_template_core/releases/download/v0.1.2/pdfjs-template-core-0.1.2.tgz pdf-lib @pdf-lib/fontkit
```

- The package name is `@pdfjs-template/core` (`import { PdfTemplate } from '@pdfjs-template/core'`)
- `pdf-lib` and `@pdf-lib/fontkit` are peer dependencies; install them too (both MIT)
- Japanese text needs a Japanese font file (TrueType / OpenType), e.g. [BIZ UDPGothic / BIZ UDPMincho](https://fonts.google.com/?query=BIZ+UDP) (SIL Open Font License 1.1)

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
