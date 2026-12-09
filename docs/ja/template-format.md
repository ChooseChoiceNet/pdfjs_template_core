# テンプレートファイル（.pdfjs）

[English](../en/template-format.md) | **日本語** ・ [ドキュメント一覧](./README.md)

テンプレートファイルは UTF-8 の JSON です。拡張子は `.pdfjs`、MIME タイプは `application/json` です。
型定義は [`src/types.ts`](../../src/types.ts) にあります。

## 単位と座標

- 位置・大きさ: **mm**
- 文字サイズ・線の太さ: **pt**（1 pt = 1/72 インチ）
- パーツの位置は、そのパーツが入っている**セクションの左上**からの距離です

## 全体（TemplateDesign）

```jsonc
{
  "format": "pdfjs-template",   // 固定
  "version": 1,                 // 形式のバージョン
  "name": "請求書",             // テンプレート名（PDF のタイトルにも使う）
  "page": { … },                // ページ設定
  "defaults": { "font": { "size": 10, "family": "gothic", "color": "#000000" } },
  "sections": [ … ],            // セクション
  "variables": [ … ],           // 変数の定義と設定値
  "dummy": { … },               // プレビュー用のダミーデータ
  "output": { … }               // PDF 出力の設定（省略可）
}
```

| 項目 | 型 | 説明 |
| --- | --- | --- |
| `format` | `"pdfjs-template"` | 形式の識別子。違うと読み込みエラー |
| `version` | number | 形式のバージョン（現在 `1`）。新しいバージョンは読み込みエラー |
| `name` | string | テンプレート名。ファイル名とは別 |
| `page` | PageSettings | ページ設定 |
| `defaults.font` | FontDef | 全体の既定フォント |
| `sections` | Section[] | ヘッダー（0〜1）・コンテンツ（0 以上）・フッター（0〜1） |
| `variables` | VariableDef[] | 変数の定義。保存時にパーツから自動検出される |
| `dummy` | object | プレビュー用のダミーデータ |
| `output` | OutputSettings | PDF のバージョン・フォントの埋め込み |

## ページ設定（PageSettings）

| 項目 | 型 | 説明 |
| --- | --- | --- |
| `size` | `A3` \| `A4` \| `A5` \| `B4` \| `B5` \| `Letter` \| `Legal` \| `custom` | 用紙サイズ（B は JIS） |
| `orientation` | `portrait` \| `landscape` | 向き |
| `width` / `height` | number (mm) | `size: "custom"` のときの大きさ |
| `margin` | `{ top, right, bottom, left }` (mm) | 余白 |
| `headerOn` | `all` \| `first` \| `notFirst` \| `none` | ヘッダーを出すページ |
| `footerOn` | `all` \| `last` \| `notLast` \| `none` | フッターを出すページ |
| `background` | `PageBackground`（省略可） | 背景 PDF（下記） |

### 背景 PDF（PageBackground）

既存の PDF（申込書などの書式）のページを、各ページのパーツの下に用紙サイズいっぱいに描きます。JavaScript 版は pdf-lib の `embedPdf`、PHP 版（[tcpdf-template](https://github.com/ChooseChoiceNet/tcpdf_template_core)）は FPDI で同じ設定を解釈します。

| 項目 | 型 | 説明 |
| --- | --- | --- |
| `src` | `string` | PDF の data URL（`data:application/pdf;base64,…`）。空なら `fileName` を使う（PHP 版のみ、テンプレートと同じフォルダーから読む） |
| `fileName` | `string` | 元のファイル名（表示用） |
| `page` | `number` | 1 ページ目に使う背景 PDF のページ（1 始まり。既定 1） |
| `apply` | `all` \| `first` \| `sequence` | `all` = 全ページに同じページ / `first` = 1 ページ目だけ / `sequence` = n ページ目に `page + n − 1` ページ（足りなければ最後のページ） |

## セクション（Section）

| 項目 | 型 | 説明 |
| --- | --- | --- |
| `id` | string | ID |
| `kind` | `header` \| `content` \| `footer` | 種類 |
| `height` | number (mm) | 高さ |
| `parts` | Part[] | パーツ。**配列の順が重なり順**（後ろほど手前に描く） |
| `pageBreakBefore` | boolean | コンテンツのみ。このセクションの前で改ページ |

レイアウトの規則は [フォントと PDF 出力](./fonts-and-output.md#レイアウトの規則) を参照してください。

## パーツ共通（PartBase）

| 項目 | 型 | 説明 |
| --- | --- | --- |
| `id` | string | ID（線の接続先として使う） |
| `type` | string | パーツの種類 |
| `x` / `y` | number (mm) | セクション左上からの位置 |
| `w` / `h` | number (mm) | 大きさ |
| `style` | BoxStyle | 書式 |

## パーツの種類

テキストを持つ項目には、すべて `{{変数}}` を書けます（[変数と書式](./variables.md)）。

### `label` ラベル / `title` タイトル

| 項目 | 説明 |
| --- | --- |
| `text` | テキスト（改行可） |

### `datetime` 日時

| 項目 | 説明 |
| --- | --- |
| `variable` | 値を受け取る変数名。空なら出力時の日時（`RenderOptions.now`） |
| `format` | 日付の書式（例: `yyyy年M月d日`） |
| `prefix` | 前に付ける文字（例: `発行日：`） |

### `address` 住所

| 項目 | 説明 |
| --- | --- |
| `postal` | 郵便番号 |
| `postalMark` | `〒` を付ける |
| `address` | 住所（改行可） |

### `phone` 電話番号

| 項目 | 説明 |
| --- | --- |
| `tel` / `fax` | 番号。空の項目は出力しない |
| `telLabel` / `faxLabel` | ラベル（例: `TEL`） |
| `layout` | `inline`（横に並べる）/ `stack`（縦に並べる） |

### `recipient` 宛先

| 項目 | 説明 |
| --- | --- |
| `company` / `department` / `name` | 会社名・部署・氏名。空の行は詰める |
| `honorific` | 敬称（様・御中・殿 など） |

### `image` 画像

| 項目 | 説明 |
| --- | --- |
| `src` | PNG / JPEG の data URL。空なら変数の値だけを使う |
| `fileName` | 元のファイル名（表示用） |
| `variable` | 値（data URL）を受け取る変数名。値があれば `src` より優先 |
| `fit` | `contain`（縦横比を保つ）/ `stretch`（枠いっぱい） |

位置揃えは `style.align` / `style.vAlign` です。

### `shape` 図形

| 項目 | 説明 |
| --- | --- |
| `shape` | `rect` `roundRect` `ellipse` `triangle` `rightTriangle` `diamond` `parallelogram` `trapezoid` `pentagon` `hexagon` `octagon` `star` `cross` `arrowRight` `arrowLeft` `arrowUp` `arrowDown` `chevron` `balloon` |
| `fill` | 塗り（省略 = 透明） |
| `stroke` | 枠線（LineDef） |
| `radius` | 角丸の半径（mm。`roundRect` / `balloon`） |
| `text` | 中の文字 |

### `line` 線

```json
{
  "type": "line",
  "start": { "x": 10, "y": 5, "arrow": "circle" },
  "end": { "x": 60, "y": 20, "arrow": "arrow", "attach": { "partId": "part_abc", "anchor": "l" } },
  "line": { "width": 1, "style": "solid", "color": "#000000" },
  "x": 10, "y": 5, "w": 50, "h": 15, "style": {}
}
```

| 項目 | 説明 |
| --- | --- |
| `start` / `end` | 端の位置（セクション内 mm）。これが実体で、`x` / `y` / `w` / `h` は両端を囲む枠（自動計算） |
| `start.arrow` / `end.arrow` | 端の形: `none` `arrow`（塗りの矢印）`open`（線の矢印）`circle` `square` `diamond` |
| `start.attach` / `end.attach` | `{ partId, anchor }`。同じセクションのパーツに接続し、相手が動くと端も付いていく |
| `line` | 太さ・線種・色（LineDef） |

`anchor`: `tl`（左上）`t`（上）`tr`（右上）`r`（右）`br`（右下）`b`（下）`bl`（左下）`l`（左）`c`（中央）。

旧形式の `direction`（`horizontal` / `vertical` / `diagonal` / `diagonal2`）は読み込み時に `start` / `end` へ変換されます。

### `table` 表

| 項目 | 説明 |
| --- | --- |
| `direction` | `horizontal`（見出しが上・データは下へ）/ `vertical`（見出しが左・データは右へ） |
| `dataVar` | データ（配列）を受け取る変数名。空で `minRows` も 0 なら、見出し・フッターの行だけの固定の表になる（デザイナーでもデータ行の見本を出さない） |
| `columns` | 項目（横方向の表では列） |
| `header` / `footer` | 見出し / フッターの行（複数可） |
| `rowSize` | データ行の高さ（縦方向ではデータ列の幅）mm |
| `minRows` | 最低行数。データが少なくても空行で埋める |
| `repeatHeader` | 改ページ時に見出しを繰り返す |
| `outerBorder` / `innerBorder` | 外枠 / 内側の罫線（LineDef） |
| `headerStyle` / `bodyStyle` / `footerStyle` | 帯ごとの書式 |
| `stripe` | 偶数行の背景色（縞模様） |

`columns[]`（TableColumn）:

| 項目 | 説明 |
| --- | --- |
| `id` | ID |
| `size` | 幅（縦方向では高さ）mm |
| `field` | データ行から読む項目名 |
| `format` | 書式（例: `#,##0`） |
| `text` | データセルのテキスト（空なら `field` の値。例: `{{qty}} 個`） |
| `style` | データセルの書式 |
| `graphic` | データセルに描く画像・図形（CellGraphic） |

`header[]` / `footer[]`（TableLine）: `{ size, cells: TableCell[] }`。`cells` の数は列数と同じです。

TableCell:

| 項目 | 説明 |
| --- | --- |
| `text` | テキスト。フッターでは集計（`{{sum:amount}}` など）が使える |
| `colSpan` | 項目方向の結合数 |
| `rowSpan` | 行方向の結合数 |
| `style` | セルの書式（表の罫線より優先） |
| `graphic` | セルに描く画像・図形 |

CellGraphic:

| 項目 | 説明 |
| --- | --- |
| `kind` | `image` / `shape` |
| `src` / `variable` / `fit` | 画像。データ列の `variable` は行の項目名も使える（行 → 全体の順に探す） |
| `shape` / `fill` / `stroke` / `radius` | 図形 |
| `inset` | セル内の余白（mm） |
| `place` | `fill`（既定）= セルいっぱい（`inset` の内側）/ `box` = 大きさと位置を指定 |
| `w` / `h` | `box`: 幅・高さ（mm）。セル（`inset` の内側）より大きい場合はセルに収める |
| `align` / `vAlign` | `box`: セル内の位置。`left` / `center` / `right`、`top` / `middle` / `bottom`（既定は中央） |
| `dx` / `dy` | `box`: その位置からずらす量（mm、右・下がプラス） |
| `textPos` | `box`: セルの文字の位置。`over`（既定）= 図に重ねる（セル全体）/ `top` / `bottom` / `left` / `right` = 図の上・下・左・右の空いた部分 |
| `gap` | `box`: 図と文字の間隔（mm、既定 1） |

表の罫線は、セルの境界ごとに 1 本だけ描きます。線は次の順で決まります。

1. どちらかのセルが辺ごとの枠線（`borderTop` など）を指定していれば、それを使う。両側のセルが指定していれば太い方（二重線は 3 倍の太さとして比べる）
2. どちらも指定していなければ、セルの `border` と表の `outerBorder`（表の外周）/ `innerBorder`（内側）のうち太い方

`box` で画像を「縦横比を保つ」にした場合、画像は指定した枠の中で `align` / `vAlign` に寄せて描きます。文字の揃え・余白はセルの書式（`style`）に従い、`textPos` で決まった範囲の中に配置します。

## 書式（BoxStyle）

| 項目 | 説明 |
| --- | --- |
| `font` | FontDef |
| `align` | `left` / `center` / `right` |
| `vAlign` | `top` / `middle` / `bottom` |
| `bg` | 背景色（省略 = 透明） |
| `border` | 枠線（LineDef、4 辺共通） |
| `borderTop` / `borderRight` / `borderBottom` / `borderLeft` | 辺ごとの枠線（LineDef）。`border` より優先。`width: 0` で線なし |
| `padding` | 内側の余白（mm） |

FontDef:

| 項目 | 説明 |
| --- | --- |
| `size` | 文字サイズ（pt） |
| `family` | `gothic` / `mincho`（同梱）またはシステムのフォントファミリー名（例: `Hiragino Sans`） |
| `bold` / `italic` / `underline` / `strike` | 太字・斜体・下線・取り消し線 |
| `color` | 文字色 |

LineDef: `{ width (pt), style: solid | dashed | dotted | double | none, color }`。

書式は `defaults` → パーツ（→ 表の帯 → 列 / セル）の順に合成され、後ろの指定が優先です。`font` は項目ごとに合成されます。

## 変数（VariableDef）

| 項目 | 説明 |
| --- | --- |
| `name` | 変数名 |
| `type` | `string` / `number` / `date` / `image` / `array` |
| `label` | 表示名・説明 |
| `fields` | 配列の項目名 |
| `value` | 設定値。PDF 出力時に使う |

## 出力設定（OutputSettings）

| 項目 | 説明 |
| --- | --- |
| `pdfVersion` | `1.3` / `1.4` / `1.5` / `1.6` / `1.7`（既定）/ `2.0` |
| `embedFonts` | `{ [ファミリー名]: boolean }`。`false` で埋め込まない（既定は埋め込む） |

## 例

```json
{
  "format": "pdfjs-template",
  "version": 1,
  "name": "お知らせ",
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
        { "id": "p2", "type": "label", "x": 0, "y": 16, "w": 180, "h": 20, "text": "{{name}} 様\n{{message}}", "style": {} }
      ]
    }
  ],
  "variables": [],
  "dummy": { "title": "お知らせ", "name": "山田 太郎", "message": "本文" }
}
```
