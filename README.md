# Shopify CSV lint

Find product import errors before uploading a CSV to Shopify. Each finding points to a line and field. Duplicate variants and conflicting option names also point to the earlier row.

Runs locally on Node.js 20+ with no dependencies. The linter reads the file without modifying it or contacting Shopify or image hosts.

```sh
git clone https://github.com/mejiasd3v/shopify-csv-lint.git
cd shopify-csv-lint
node --test
node bin/shopify-csv-lint.mjs fixtures/variants.csv
node bin/shopify-csv-lint.mjs fixtures/broken-variants.csv
node bin/shopify-csv-lint.mjs fixtures/broken-bom.csv --json
```

The synthetic broken examples intentionally exit 1. In `broken-variants.csv`, line 3 changes all three option names, uses `$19.99`, points to a relative image and has an invalid status. Line 4 repeats the variant from line 2.

## Lint your own file

```sh
node bin/shopify-csv-lint.mjs ~/Downloads/products.csv
node bin/shopify-csv-lint.mjs - --format json < ~/Downloads/products.csv
```

Use a comma-separated UTF-8 file. The header must include `Handle` or `URL handle`. Other fields are checked when present.

| Check | Rule |
| --- | --- |
| Handle | Required on each row. Use lowercase ASCII letters, digits and single hyphens between words. |
| Option1–3 Name | Keep each option name consistent within a handle. A blank continuation cell inherits the first name for that option. |
| Duplicate variant | The same handle and all three option values recur, ignoring case and surrounding spaces in values. Additional photo rows are skipped for this check. |
| Variant Price, Variant Compare At Price, Cost per item | Nonnegative numbers with up to two decimals, such as `19.99`. Remove currency symbols and grouping separators. |
| Image Src | Absolute HTTP or HTTPS URL without embedded credentials. Availability is unchecked. |
| Status | When populated, use `active`, `draft` or `archived`. |
| UTF-8 BOM | The leading byte order mark is reported on line 1 and stripped for parsing. |

The newer headers `Price`, `Compare-at price` and `Product image URL` also work. Quoted commas, escaped quotes and multiline cells are supported. Line numbers refer to the first physical line of each record.

Markdown is the default. Use `--json` or `--format json` for structured findings. Exit **0** means no findings, **1** means review and **2** means a usage, encoding, file or CSV structure error.

These checks cover common import problems. Store settings and other Shopify fields can still affect an import. To make a corrected copy and review the change log, use the [browser-local Filevix Shopify CSV auto-repair tool](https://filevix.com/shopify-csv-repair).

[MIT license](LICENSE)
