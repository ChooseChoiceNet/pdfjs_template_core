# @pdfjs-template/core

[English](./README.en.md) | **日本語**

JSON 形式のテンプレートファイル（`.pdfjs`）と変数の値から PDF を生成する TypeScript ライブラリです。
UI に依存しないので、ブラウザ・Node.js・VS Code 拡張のどこでも動きます。

- 帳票向けのパーツ: ラベル・タイトル・日時・住所・電話番号・宛先・表・線・画像・図形
- 表は複数行の見出し / フッター、結合セル、集計（合計・平均など）、縦方向（見出しが左）に対応し、データが増えると自動で改ページ
- `{{変数}}` / `{{変数|書式}}` による差し込み。数値・日付（和暦を含む）の書式
- 日本語フォント（TrueType / OpenType / TTC）の埋め込み、または埋め込まずに名前だけを指定
- PDF のバージョン（1.3〜2.0）を選択可能

テンプレートを GUI で作るには [`@pdfjs-template/designer`](../pdfjs-template-designer)、VS Code / Cursor では [PDF Template Designer 拡張](../pdfjs-template-vscode) を使います。

## インストール

```bash
npm install @pdfjs-template/core pdf-lib @pdf-lib/fontkit
```

`pdf-lib` と `@pdf-lib/fontkit` は peerDependencies です（どちらも MIT）。

## 使い方

```ts
import { PdfTemplate } from '@pdfjs-template/core'

// .pdfjs（JSON）を読み込む
const t = PdfTemplate.parse(await file.text())

// 変数の一覧
console.log(t.variables) // [{ name: 'name', type: 'string', ... }, { name: 'items', type: 'array', fields: [...] }]

// 値を設定する
t.setValue('name', '山田 太郎') // テンプレートに無い変数名はエラー
  .setValues({
    issueDate: '2026-11-28',
    items: [{ name: 'りんご', qty: 2, price: 150, amount: 300 }],
  })

// PDF を作る（日本語を出すにはフォントが必要）
const pdf: Uint8Array = await t.toPdf({
  fonts: { gothic: gothicTtf, gothicBold: gothicBoldTtf, mincho: minchoTtf },
})

// 値を設定したテンプレートとして保存する
const json: string = t.toJSON()
```

関数として使う場合は `renderPdf(design, data, options)`・`parseDesign(json)`・`detectVariables(design)` などを使います。

## ドキュメント

| ドキュメント | 内容 |
| --- | --- |
| [API リファレンス](./docs/ja/api.md) | `PdfTemplate`・`renderPdf`・モデル操作・フォントユーティリティなど |
| [テンプレートファイル（.pdfjs）](./docs/ja/template-format.md) | JSON の構造、セクション・パーツ・表・線・書式の全項目 |
| [変数と書式](./docs/ja/variables.md) | `{{変数}}` の書き方、数値・日付の書式、予約語、集計 |
| [フォントと PDF 出力](./docs/ja/fonts-and-output.md) | フォントの指定と埋め込み、PDF バージョン、レイアウトの規則 |

## 動作環境

- ES2022 以降をサポートするブラウザ / Node.js 18 以降
- パッケージは TypeScript のソース（`src/index.ts`）をそのまま公開しています。バンドラー（Vite・webpack・esbuild など）か、TypeScript を扱える実行環境で使ってください。

## ライセンス

[Apache License 2.0](./LICENSE)
