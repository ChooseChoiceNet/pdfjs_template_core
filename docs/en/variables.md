# Variables and formats

**English** | [日本語](../ja/variables.md) ・ [Documentation index](./README.md)

## Syntax

`{{name}}` in a text is replaced with the value. A format goes after `|`.

```text
Dear {{name}},
Total {{total|$#,##0.00}}
Issued {{issueDate|yyyy/MM/dd}}
{{customer.address.city}}      … dotted paths read nested objects
```

- Missing values (`undefined` / `null`) become an empty string
- Whitespace around the name is ignored (`{{ name }}` works too)
- Without a format, a `Date` is shown as `yyyy/MM/dd` and anything else as a string

## Value lookup

1. Reserved words and aggregates (below)
2. Inside a table data row: the row's fields
3. The global data (`data` of `renderPdf` / values / dummy data)

## Reserved words

| Variable | Value |
| --- | --- |
| `{{_page}}` | Page number (from 1) |
| `{{_pages}}` | Page count |
| `{{_no}}` | Table row number (from 1; inside data rows only) |
| `{{_now}}` | Date/time of output (`RenderOptions.now`) |

## Aggregates (table footers)

Footer cells of a table can aggregate all of the table's data.

| Syntax | Value |
| --- | --- |
| `{{sum:field}}` | Sum (non-numeric values are ignored; 0 when there is no data) |
| `{{avg:field}}` | Average |
| `{{max:field}}` / `{{min:field}}` | Maximum / minimum |
| `{{count}}` | Row count |

Formats work too: `{{sum:amount|#,##0}}`.

## Number formats

A format that contains `#` and `0` is treated as a number format. Text before and after the digits is output as is.

| Format | Result for 1234.5 |
| --- | --- |
| `#,##0` | `1,235` |
| `#,##0.00` | `1,234.50` |
| `0` | `1235` |
| `¥#,##0` / `$#,##0` | `¥1,235` / `$1,235` |
| `#,##0円` | `1,235円` |
| `0.0%` (for 0.125) | `12.5%` |

- The number of decimals is the number of digits after `.` in the pattern (rounded)
- `,` adds thousands separators
- `%` multiplies by 100
- Negative numbers get a leading `-`
- Strings with commas such as `"1,234"` are treated as numbers

## Date formats

A format that contains any of `yMdHhms` is treated as a date format. Values can be a `Date`, a number (milliseconds) or a string (`2026-11-28`, `2026/11/28 09:05`, ISO, …). Date-only strings such as `2026-11-28` are midnight local time.

| Token | Meaning | Example (2026-11-28 09:05:03) |
| --- | --- | --- |
| `yyyy` / `yy` | Year | `2026` / `26` |
| `MM` / `M` | Month | `11` |
| `dd` / `d` | Day | `28` |
| `ddd` / `dddd` | Weekday (Japanese) | `土` / `土曜日` |
| `HH` / `H` | Hour (24 h) | `09` / `9` |
| `hh` / `h` | Hour (12 h) | `09` / `9` |
| `mm` / `m` | Minute | `05` / `5` |
| `ss` / `s` | Second | `03` / `3` |
| `tt` | AM / PM (Japanese: 午前 / 午後) | `午前` |
| `gg` / `g` | Japanese era | `令和` / `R` |
| `ee` / `e` | Year of the Japanese era | `08` / `8` |

- Eras: Meiji, Taisho, Showa, Heisei and Reiwa
- Text in `"…"` / `'…'` is output literally (e.g. `yyyy"年"`)

Examples:

| Format | Result |
| --- | --- |
| `yyyy/MM/dd` | `2026/11/28` |
| `yyyy-MM-dd HH:mm` | `2026-11-28 09:05` |
| `yyyy年M月d日(ddd)` | `2026年11月28日(土)` |
| `ggee年M月d日` | `令和08年11月28日` |
| `tth時m分` | `午前9時5分` |

## Variable detection

`detectVariables` collects variables from the following places; they are synchronized to `variables` on every save.

| Place | Type |
| --- | --- |
| Texts of labels, titles, addresses, phone numbers, recipients and shapes; table header / footer cells | `string` |
| A date part's `variable` | `date` |
| An image part's `variable` | `image` |
| A table's `dataVar` (`fields` = column `field`s, variables in column `text`, footer aggregate targets) | `array` |

Reserved words and aggregates are not registered. For nested paths (`customer.name`) the first name (`customer`) is registered.
