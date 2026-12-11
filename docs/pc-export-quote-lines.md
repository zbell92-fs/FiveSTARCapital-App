# Ask for Tim's PC: add quote line items to the app export

Paste this to the Claude session on Tim's PC (in the "Jobber API" folder):

> Please add quote line items to the app export, for both companies. READ-ONLY toward Jobber; don't open or print the
> tokens_*.json files.
> For every quote in the pull, fetch its line items from Jobber's GraphQL API (quote { quoteNumber amounts { total } salesperson { name }
> lineItems { nodes { name description quantity unitPrice totalPrice optional textOnly sortOrder } } }), paging as needed,
> and write `app_export\<company>\quote_lines.jsonl`, one line per quote:
> {"quotenumber": "375", "total": 82378.0, "salesperson": "<name or null>", "lines": [{"name": ..., "description": ..., "quantity": ..., "unitPrice": ...,
> "totalPrice": ..., "optional": false, "textOnly": false, "sortOrder": 0}, ...]}
> Keep values exactly as Jobber returns them. Only quotes whose line items changed since the last export need refetching;
> on the first run fetch them all. Add the count to STATUS.json, then zip `app_export\capital\` as before.

The cloud session loads it with `scripts/jobber-load.py <ref> capital <folder>` (kind quote_lines -> import_jobber_lines).
