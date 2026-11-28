# API リファレンス

[English](../en/api.md) | **日本語** ・ [ドキュメント一覧](./README.md)

`@pdfjs-template/core` が公開する API です。型の詳細は [テンプレートファイル](./template-format.md) を参照してください。

- [PdfTemplate クラス](#pdftemplate-クラス)
- [PDF の生成](#pdf-の生成)
- [読み込み・保存・変数](#読み込み保存変数)
- [テンプレートの作成](#テンプレートの作成)
- [線](#線)
- [表](#表)
- [書式・差し込み](#書式差し込み)
- [図形](#図形)
- [フォントファイル](#フォントファイル)
- [定数](#定数)

## PdfTemplate クラス

テンプレートファイルを読み込み、変数に値を設定して PDF を作るためのクラスです。

```ts
import { PdfTemplate } from '@pdfjs-template/core'

const t = PdfTemplate.parse(json)
t.setValues({ name: '山田 太郎' })
const pdf = await t.toPdf({ fonts })
```

| メンバー | 説明 |
| --- | --- |
| `static parse(src: string \| object): PdfTemplate` | JSON 文字列またはオブジェクトから読み込む。形式が違うと `TemplateFormatError` |
| `new PdfTemplate(design: TemplateDesign)` | テンプレートのオブジェクトから作る（内部で複製し、変数を検出し直す） |
| `readonly design: TemplateDesign` | テンプレート本体 |
| `name: string` | テンプレート名 |
| `variables: readonly VariableDef[]` | 変数の定義（名前・型・ラベル・設定値） |
| `variableNames: string[]` | 変数名の一覧 |
| `getValue(name): unknown` | 設定値を取得 |
| `setValue(name, value, strict = true): this` | 値を設定。`strict` のとき、テンプレートに無い変数名はエラー（`false` なら追加） |
| `setValues(values, strict = false): this` | まとめて設定。既定では無い変数名も追加 |
| `clearValues(): this` | 設定値をすべて消す |
| `values: Record<string, unknown>` | 現在の設定値（未設定の変数は含まない） |
| `dummy: Record<string, unknown>` | プレビュー用のダミーデータ（無い分は自動生成） |
| `toPdf(options?): Promise<Uint8Array>` | PDF を作る（下記） |
| `toJSON(pretty = true): string` | テンプレートファイル（JSON 文字列）にする |

### `toPdf(options)`

`RenderOptions` に加えて次を指定できます。

| オプション | 型 | 説明 |
| --- | --- | --- |
| `data` | `Record<string, unknown>` | 一時的に使う値。テンプレートの設定値より優先 |
| `useDummy` | `boolean` | 値の無い変数をダミーデータで補う |

値の優先順位は `data` → 設定値（`setValue`）→ ダミー（`useDummy` のとき）です。

## PDF の生成

### `renderPdf(design, data?, options?): Promise<Uint8Array>`

テンプレートとデータから PDF を作ります。`PdfTemplate.toPdf` の中身です。

```ts
import { parseDesign, renderPdf } from '@pdfjs-template/core'

const pdf = await renderPdf(parseDesign(json), { name: '山田 太郎' }, { fonts, pdfVersion: '1.7' })
```

`RenderOptions`:

| オプション | 型 | 既定 | 説明 |
| --- | --- | --- | --- |
| `fonts` | `FontSet` | `{}` | 使うフォント（下記）。無いと英数字のみ（標準フォント） |
| `now` | `Date` | 現在 | 日時パーツで変数が空のときの日時、`{{_now}}` の値 |
| `subsetFonts` | `boolean` | `false` | フォントをサブセット化する。pdf-lib のサブセット化は CJK フォントで字形が欠けることがあるため既定は無効 |
| `title` | `string` | テンプレート名 | PDF のタイトル（文書のプロパティ） |
| `pdfVersion` | `PdfVersion` | テンプレートの `output.pdfVersion` → `'1.7'` | `'1.3'`〜`'2.0'` |
| `embedFonts` | `Record<string, boolean>` | テンプレートの `output.embedFonts` | ファミリーごとに埋め込むか。`false` で名前だけを指定 |

`FontSet`:

| キー | 説明 |
| --- | --- |
| `gothic` / `gothicBold` | ゴシック体（`family: 'gothic'`）の標準 / 太字 |
| `mincho` / `minchoBold` | 明朝体（`family: 'mincho'`）の標準 / 太字 |
| `custom` | `{ [ファミリー名]: { regular?, bold? } }`。システムフォントなど |

値は TrueType / OpenType のバイト列（`ArrayBuffer` / `Uint8Array`）です。TTC は先頭の書体を使います。太字が無い場合は重ね描きで太らせます。詳しくは [フォントと PDF 出力](./fonts-and-output.md)。

### `usedFontFamilies(design): string[]`

テンプレートで使われているフォントファミリー（`gothic` / `mincho` / システムフォント名）を返します。出力前に必要なフォントだけを読み込むのに使います。

### `familyKey(font?: FontDef): string`

フォント指定からファミリーのキーを返します（未指定は `'gothic'`）。

## 読み込み・保存・変数

| 関数 | 説明 |
| --- | --- |
| `parseDesign(src: string \| object): TemplateDesign` | JSON を検証し、足りない項目を既定値で補う。旧形式の線も変換する。不正なら `TemplateFormatError` |
| `stringifyDesign(design, pretty = true): string` | JSON 文字列にする |
| `detectVariables(design): VariableDef[]` | パーツから変数を検出する。既存の定義（型・ラベル・値）は引き継ぐ |
| `createDummyData(design, rows = 5): Record<string, unknown>` | 変数一覧からダミーデータを作る（既存のダミー値は残す。画像は作らない） |
| `valuesOf(design): Record<string, unknown>` | 変数の設定値をデータオブジェクトにする |
| `class TemplateFormatError extends Error` | テンプレートの形式エラー |

変数の型は、使われ方から決まります。

| 型 | 決まり方 |
| --- | --- |
| `array` | 表の `dataVar`。`fields` に列の項目名・集計対象が入る |
| `image` | 画像パーツの `variable` |
| `date` | 日時パーツの `variable` |
| `string` | テキスト中の `{{変数}}`（ユーザーが `number` / `date` に変えた指定は引き継ぐ） |

## テンプレートの作成

| 関数 | 説明 |
| --- | --- |
| `createEmptyDesign(name?): TemplateDesign` | 空のテンプレート（A4 縦・余白 上下 12 / 左右 15 mm） |
| `createSampleDesign(locale?): TemplateDesign` | 請求書のサンプル（`locale`: `'ja'` / `'en'`、既定 `'ja'`） |
| `createSection(kind): Section` | セクションを作る（`header` / `content` / `footer`） |
| `createPart(type, locale?): Part` | 既定値でパーツを作る（`locale` で既定の文字の言語を選ぶ。既定 `'ja'`） |
| `createTable(locale?): TablePart` | 既定の表 |
| `defaultPage(): PageSettings` | 既定のページ設定 |
| `pageSizeMm(page): { width, height }` | 用紙の幅・高さ（mm、向きを反映） |
| `movePart(part, x, y)` | パーツを移動する（線は両端も動かす） |
| `mergeStyle(...styles): BoxStyle` | 書式を合成する（後ろが優先。`font` は項目ごと） |
| `newId(prefix?): string` | ID を作る |
| `line(width?, style?, color?): LineDef` | 線の定義を作る |

## 線

| 関数 | 説明 |
| --- | --- |
| `createLine(x1, y1, x2, y2, line?): LinePart` | 2 点を結ぶ線を作る |
| `lineBox(start, end): { x, y, w, h }` | 両端を囲む枠 |
| `normalizeLine(part): LinePart` | 旧形式（`direction`）を `start` / `end` に変換し、枠を揃える |
| `anchorPoint(rect, anchor): { x, y }` | パーツの接続位置（`tl` / `t` / `tr` / `r` / `br` / `b` / `bl` / `l` / `c`） |
| `syncLines(parts): Part[]` | 接続した端を接続先に合わせる（接続先が無ければ接続を外す） |
| `lineVector(part): { length, angle }` | 長さ（mm）と角度（度。右 = 0、反時計回りが正） |
| `setLineVector(part, length, angle): LinePart` | 始点を基準に、長さと角度から終点を決める |

## 表

| 関数 | 説明 |
| --- | --- |
| `normalizeTable(table): TablePart` | 列数に合わせて見出し / フッターのセル数を揃える |
| `tableDesignSize(table, rows?): { w, h }` | 設計上の大きさ（mm） |
| `layoutBand(lines, fieldCount): GridCell[]` | 結合を考慮して描画するセルの一覧を作る |

## 書式・差し込み

詳しくは [変数と書式](./variables.md)。

| 関数 | 説明 |
| --- | --- |
| `fillText(template, ctx): string` | `{{変数}}` を値で置き換える |
| `resolveKey(key, ctx): unknown` | 変数名・予約語・集計を値にする |
| `formatValue(value, format?): string` | 値を書式に従って文字列にする |
| `formatDate(date, format): string` | 日付の書式 |
| `formatNumber(n, format): string` | 数値の書式 |
| `toDate(value): Date \| null` | 日付として解釈する（`2026/11/28` などはローカル日付） |
| `getPath(obj, 'a.b.c'): unknown` | ドット区切りで値を読む |
| `PLACEHOLDER` / `AGGREGATE` | `{{…}}` と集計の正規表現 |

`FillContext`: `{ data, row?, rowIndex?, rows?, page?, pages?, now? }`。

## 図形

| 関数 | 説明 |
| --- | --- |
| `shapePath(kind, w, h, r?): string` | 図形の SVG パス（左上原点・下向き正）。デザイナーと PDF で同じパスを使う |
| `shapeTextBox(kind, w, h)` | 図形の中でテキストを置く領域 |
| `arrowHead(kind, tip, from, width, unit?)` | 線の端の形（矢印など）の SVG パス。`cut` だけ線を短くすると先端から線がはみ出さない |
| `SHAPE_LABELS` | 図形の表示名 |

## フォントファイル

| 関数 | 説明 |
| --- | --- |
| `readFontFaces(read: ByteReader): Promise<FontFace[]>` | 書体の一覧（ファミリー・スタイル・PostScript 名・日本語名・太さ）を読む。必要な部分だけ読む |
| `bytesReader(bytes): ByteReader` | メモリ上のフォントの読み取り関数 |
| `extractFont(bytes, which = 0): Promise<Uint8Array>` | TTC から書体（番号または PostScript 名）を取り出して単体のフォントにする |
| `isCollection(bytes): boolean` | TTC かどうか |
| `pickFace(faces, bold)` | 書体の一覧から標準 / 太字を選ぶ |

`ByteReader` は `(offset, length) => Promise<Uint8Array>` です。Node.js ならファイルハンドルで一部だけ読む関数を渡せます。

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

## 定数

| 定数 | 値 |
| --- | --- |
| `TEMPLATE_FORMAT` | `'pdfjs-template'` |
| `TEMPLATE_VERSION` | `1` |
| `TEMPLATE_EXTENSION` | `'.pdfjs'` |
| `TEMPLATE_MIME` | `'application/json'` |
| `MM_TO_PT` | `72 / 25.4` |
| `PAGE_SIZES` | 用紙サイズ（mm） |
| `PDF_VERSIONS` | `['1.3', '1.4', '1.5', '1.6', '1.7', '2.0']` |
| `PART_LABELS` / `SECTION_LABELS` / `ANCHOR_LABELS` / `ARROW_LABELS` / `SHAPE_LABELS` | 表示名（日本語） |
| `PART_LABELS_EN` / `SECTION_LABELS_EN` / `ANCHOR_LABELS_EN` / `ARROW_LABELS_EN` / `SHAPE_LABELS_EN` | 表示名（英語） |
| `labels(locale?): TemplateLabels` | 言語（`'ja'` / `'en'`、既定 `'ja'`）の表示名をまとめて返す（`part` / `section` / `shape` / `anchor` / `arrow`） |
| `defaultTemplateName(locale?)` | 新しいテンプレートの名前（`新しいテンプレート` / `New template`） |
