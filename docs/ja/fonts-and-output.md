# フォントと PDF 出力

[English](../en/fonts-and-output.md) | **日本語** ・ [ドキュメント一覧](./README.md)

## フォントファミリー

`font.family` には次のどれかを指定します。

| 値 | 意味 | `FontSet` のキー |
| --- | --- | --- |
| `gothic`（既定） | ゴシック体 | `gothic` / `gothicBold` |
| `mincho` | 明朝体 | `mincho` / `minchoBold` |
| それ以外の文字列 | システムのフォントファミリー名（例: `Hiragino Sans`、`Meiryo`、`Arial`） | `custom[ファミリー名]` |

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

- フォントは TrueType / OpenType（CFF を含む）のバイト列です。TTC（`.ttc`）は先頭の書体を使います。別の書体を使うときは `extractFont(bytes, 'PostScript名')` で取り出してから渡してください
- 太字のフォントが無いときは、標準のフォントを少しずらして重ね描きして太らせます
- 斜体は文字を傾けて描きます
- `gothic` / `mincho` のフォントが無いときは、PDF 標準フォント（Helvetica / Times）で描きます。この場合、英数字以外は `?` になります
- 同梱フォントの例: [BIZ UDPゴシック / BIZ UDP明朝](https://github.com/googlefonts/morisawa-biz-ud-gothic)（SIL Open Font License 1.1）

## 埋め込み

既定では、使っているフォントをすべて PDF に埋め込みます。埋め込まないフォントは `embedFonts` で指定します。

```ts
await renderPdf(design, data, { fonts, embedFonts: { gothic: false, 'Hiragino Sans': false } })
```

テンプレートに保存する場合は `output.embedFonts` に書きます（`RenderOptions.embedFonts` が優先）。

| | 埋め込む | 埋め込まない |
| --- | --- | --- |
| PDF の大きさ | フォントの分だけ大きい（日本語フォントは数 MB） | 小さい（数 KB〜） |
| 表示 | どの環境でも同じ | 開く環境にそのフォントが無いと別のフォントで表示される |
| 文字幅 | フォントの幅 | ASCII はフォントの幅（フォントがあれば）、半角カナは半角、それ以外は全角として扱う |

埋め込まないフォントは、Type0 フォント（エンコーディング `UniJIS-UCS2-H`、Adobe-Japan1）として名前だけを書きます。フォントのバイト列を渡した場合は、PostScript 名と ASCII の幅をそこから読み取ります。バイト列が無いシステムフォントは、ファミリー名を名前として使います。

> **pdf.js で表示する場合**: 埋め込まないフォントの文字を表示するには CMap が必要です。`pdfjs.getDocument({ data, cMapUrl: '…/pdfjs-dist/cmaps/', cMapPacked: true })` を指定してください。Adobe Acrobat などのビューアーは CMap を内蔵しています。

> **ライセンス**: システムのフォントを埋め込んで配布するときは、そのフォントのライセンスで PDF への埋め込みが認められているか確認してください。

### サブセット化

`subsetFonts: true` で、使った文字だけを埋め込みます。PDF は小さくなりますが、pdf-lib のサブセット化は CJK フォントで字形が欠けることがあるため、既定では無効です。

## PDF のバージョン

`pdfVersion`（または `output.pdfVersion`）で、PDF のヘッダーに書くバージョンを選びます。

| バージョン | 備考 |
| --- | --- |
| `1.3` / `1.4` | 古い環境向け。オブジェクトストリームを使わない（ファイルは少し大きくなる） |
| `1.5` / `1.6` | オブジェクトストリームを使う |
| `1.7` | 既定。ISO 32000-1 |
| `2.0` | ISO 32000-2 |

出力する内容（描画命令・フォント）はどのバージョンでも同じで、1.3 以降のビューアーで表示できる範囲に収まっています。

## レイアウトの規則

- **ヘッダー**はページの上余白の直下、**フッター**は下余白の直上に固定されます。出すページは `headerOn` / `footerOn` で選びます
- **コンテンツ**のセクションは上から順に流し込まれます
  - 表のデータが増えると、表より下にあるパーツが押し下げられます
  - 入りきらない場合は改ページし、`repeatHeader` が `true` なら見出しを繰り返します
  - 見出しの直後で改ページしないよう、見出しは最初のデータ行と一緒に判定します
  - 表以外のパーツが入りきらない場合は、そのパーツ以降を次のページへ送ります
  - `pageBreakBefore` のセクションは新しいページから始まります
- **縦方向の表**（見出しが左）は改ページせず、本文の幅に入るデータ列だけを出力します
- **重なり順**: 配置（押し下げ・改ページ）は位置で決め、描画はセクションの `parts` の順（後ろほど手前）で行います。ヘッダー → コンテンツ → フッターの順に重なります
- **線の接続**: 出力前に、接続した線の端を接続先に合わせます（JSON を直接編集した場合も）。線は接続先と一緒に押し下げられるとは限らないため、表より下で接続するときは同じ位置関係になるよう配置してください
