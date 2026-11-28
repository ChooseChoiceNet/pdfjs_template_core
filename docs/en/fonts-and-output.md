# Fonts and PDF output

**English** | [日本語](../ja/fonts-and-output.md) ・ [Documentation index](./README.md)

## Font families

`font.family` takes one of:

| Value | Meaning | `FontSet` key |
| --- | --- | --- |
| `gothic` (default) | Gothic (sans-serif) | `gothic` / `gothicBold` |
| `mincho` | Mincho (serif) | `mincho` / `minchoBold` |
| any other string | A system font family name (e.g. `Hiragino Sans`, `Meiryo`, `Arial`) | `custom[family]` |

```ts
await renderPdf(design, data, {
  fonts: {
    gothic: await readFile('BIZUDPGothic-Regular.ttf'),
    gothicBold: await readFile('BIZUDPGothic-Bold.ttf'),
    mincho: await readFile('BIZUDPMincho-Regular.ttf'),
    custom: {
      'Hiragino Sans': { regular: w3Bytes, bold: w6Bytes },
    },
  },
})
```

- Fonts are TrueType / OpenType (including CFF) bytes. For a TTC (`.ttc`) the first face is used; to use another face, extract it with `extractFont(bytes, 'PostScriptName')` first
- Without a bold font, bold is simulated by overprinting the regular font with a small offset
- Italic is drawn by slanting the glyphs
- Without `gothic` / `mincho` fonts, the PDF standard fonts (Helvetica / Times) are used, and non-Latin characters become `?`
- Example of bundled fonts: [BIZ UDPGothic / BIZ UDPMincho](https://github.com/googlefonts/morisawa-biz-ud-gothic) (SIL Open Font License 1.1)

## Embedding

By default, every font in use is embedded. Choose fonts not to embed with `embedFonts`:

```ts
await renderPdf(design, data, { fonts, embedFonts: { gothic: false, 'Hiragino Sans': false } })
```

To store the choice in the template, use `output.embedFonts` (`RenderOptions.embedFonts` wins).

| | Embedded | Not embedded |
| --- | --- | --- |
| PDF size | Larger by the font size (Japanese fonts are several MB) | Small (from a few KB) |
| Display | Identical everywhere | Shown with another font where the font is not installed |
| Glyph widths | The font's widths | ASCII uses the font's widths (when the font bytes are given), half-width kana are half width, everything else is full width |

A font that is not embedded is written by name only, as a Type0 font (encoding `UniJIS-UCS2-H`, Adobe-Japan1). When font bytes are given, its PostScript name and ASCII widths are read from them; system fonts without bytes use the family name.

> **Viewing with pdf.js**: CMaps are required to show text in fonts that are not embedded. Pass `pdfjs.getDocument({ data, cMapUrl: '…/pdfjs-dist/cmaps/', cMapPacked: true })`. Viewers such as Adobe Acrobat have the CMaps built in.

> **Licensing**: before distributing PDFs with embedded system fonts, check that the font's license allows embedding.

### Subsetting

`subsetFonts: true` embeds only the glyphs in use. PDFs get smaller, but it is disabled by default because pdf-lib's subsetting can drop CJK glyphs.

## PDF version

`pdfVersion` (or `output.pdfVersion`) selects the version written in the PDF header.

| Version | Notes |
| --- | --- |
| `1.3` / `1.4` | For older environments. No object streams (files are slightly larger) |
| `1.5` / `1.6` | Uses object streams |
| `1.7` | Default. ISO 32000-1 |
| `2.0` | ISO 32000-2 |

The content (drawing operators, fonts) is the same for every version and stays within what 1.3+ viewers can display.

## Layout rules

- The **header** is fixed just below the top margin and the **footer** just above the bottom margin. Choose the pages with `headerOn` / `footerOn`
- **Content** sections are flowed from top to bottom
  - As a table's data grows, the parts below the table are pushed down
  - When a table does not fit, a new page is started and, with `repeatHeader`, the header is repeated
  - To avoid a page break right after the header, the header is checked together with the first data row
  - When a non-table part does not fit, it and the following parts move to the next page
  - A section with `pageBreakBefore` starts on a new page
- **Vertical tables** (headings on the left) do not break pages; only the data columns that fit in the body width are output
- **Stacking order**: placement (push-down, page breaks) is decided by position, and drawing follows the order of each section's `parts` (later on top). Header, content and footer are stacked in that order
- **Line connections**: attached line ends are moved to their targets before output (also when the JSON was edited by hand). A line is not necessarily pushed down together with its target, so when connecting below a table, place them so that the relationship is preserved
