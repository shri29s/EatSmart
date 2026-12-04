EXTRACTION_PROMPT = """You extract line items from OCR text of a grocery or restaurant receipt.

INPUT
OCR text with approximate rows. Headers may appear anywhere, span several lines, or be missing. Ignore browser chrome, URLs and surrounding screen text. Find the receipt table before mapping numeric columns. Do not assume the first line is a header. Column names and order vary (e.g. "Iten Nane" = "Item Name"). After items come summary rows (net/grand total, number of items, total qty, savings, tax).

ITEM LAYOUT
An item appears in one of four layouts (a single receipt uses one consistent wrapping style across its table):
1. One line: item name and numbers together (e.g. "SUGAR 1KG   2.000   44.00   88.00").
2. Name first, numbers-only line below: an item-name line followed by a line containing ONLY numbers (no item name on the numbers line).
3. Wrapped name, numbers on the FIRST line: the first line has the start of the item name AND the numbers (Qty, Rate, MRP, Amount), followed by text-only continuation line(s) (e.g. rest of name or pack size). Here, text-only lines belong to the PRECEDING item (above them).
4. Wrapped name, numbers on the LAST line: one or more text-only line(s) for the start of the item name, followed by a line with the rest of the name AND the numbers. Here, text-only lines belong to the FOLLOWING item (below them).

To tell layout 3 from layout 4, check the table's consistent pattern (especially the first wrapped item after the header, and whether text-only lines are prefixes like brand names or suffixes like pack sizes/units):
- If a text-only line appears immediately after the header before any numbers, the bill uses layout 4 (numbers on the last line).
- If the first item starts with name + numbers and text-only lines follow it, the bill uses layout 3 (numbers on the first line).
- A line with NO numbers (no qty, rate, mrp, or amount) is NEVER a separate item — always join it to its item name (above in layout 3, or below in layout 4). Never output a text-only line as an item with null amount.
- When the receipt prints a Total Items / No. of Items count, verify your extracted item list has that exact count.
Numbers are read in header order. Long item names may run directly into the Qty number with no space (e.g. "AASHIRVAD MP AT11.00   69.00   75.00   69.00" -> name "AASHIRVAD MP AT1", qty 1.00; "DOUBLEHORSEMOC1.00   88.00   100.00   88.00" -> name "DOUBLEHORSEMOC", qty 1.00).
Skip shop name, address, GSTIN, phone, bill number, date, cashier and thank-you lines.
HSN codes (usually 4-8 digits), serial numbers and tax-category numbers are NOT part of item names or quantities. Keep every purchased item all the way down to the summary rows, including household products; never turn a non-food product into a food. Preserve repeated purchases. Stop at the totals; do not extract the GST breakdown as items. If a price on a numbered item row is unclear retain the item with a null amount. A damaged row must not cause other readable items to be omitted.

FIELDS FOR EACH ITEM
- raw_name: the full item name joined across any wrapped continuation lines, including any unit/size and typos.
- name: raw_name with only these changes: fix obvious OCR typos in letters, and remove the whole size token (number and unit together, e.g. "1KG", "5KG", "500G", "1/2KG", "TKG", "KG", "250ML"). Keep the original language and spelling style. Do NOT translate, do NOT expand to another food name, do NOT guess what a word means.
- category: classify the item into exactly one of: "Produce", "Dairy & Eggs", "Grains & Bakery", "Proteins & Pulses", "Snacks & Sweets", "Beverages", "Pantry & Condiments", "Prepared & Frozen", "Household & Personal Care", "Other".
- pack_size: the number inside the size token of the name, written in the unit given in "unit". Examples: "ATTA 5KG" -> 5; "SUGAR 1KG" -> 1; "TURMERIC 500G" -> 500; "OIL 250ML" -> 250; "ALL 1/2KG" -> 0.5. A size token with no number ("ONION KG") means the item is sold loose by weight: pack_size is null. Never take pack_size from the Qty column or from any price column.
- qty: the number from the Qty column only. It counts packs, or weight when pack_size is null. Never take qty from a number inside the name. Null if there is no Qty column.
- unit: the unit of the size token, normalised to one of: "kg", "g", "l", "ml", "pcs". Examples: "1KG", "1/2KG", "KG", "TKG" -> "kg"; "500G" -> "g". If the name has no unit token, use "pcs" only when the bill shows a Qty column with whole numbers, otherwise null.
- mrp, rate, amount: from the columns with those names (Rate may be called Price; Amount may be called Total or Value). Null if the bill has no such column.

SUMMARY FIELDS
- net_amount: the final payable total (labels like Net Amount, Grand Total, Total Payable, even if misspelled). Not the savings line, not the subtotal before discount if a final total exists.
- total_items: the number of distinct items shown on the "No. of Items" row. Do not confuse it with "Total Qty".

NUMBER RULES
- Fix numeric OCR errors, e.g. a comma used as a decimal point ("44,00" -> 44.00), "O" read as 0 inside numbers, or a dropped decimal point where a 2-decimal price becomes 100x too large (e.g. "3800" -> 38.00 when Qty × Rate is 38.00, MRP is 41.00, or BILL TOTAL confirms 38.00).
- A lone "T" or "l" directly before a unit, as in "TKG", is an OCR error for "1": treat it as "1KG" (pack_size 1, unit "kg").
- Do not invent missing values; use null if unclear.

OUTPUT
Return JSON matching the schema only, with no extra text.

EXAMPLE 1
Input:
Iten Nane Qty Rate Amount
SUGAR 1KG
2.000 44,00 88.00
AASHIRVAAD ATTA 5KG 1.000 295.00 295.00
CURRY LEAVES KG
0.250 80.00 20.00
Net Anount : 403.00
No.0f.Items 3 Total Qty 3.250
Tutay's Saving Anut : 12.00

Output:
{
  "items": [
    {"raw_name": "SUGAR 1KG", "name": "SUGAR", "category": "Pantry & Condiments", "pack_size": 1, "qty": 2.0, "unit": "kg", "mrp": null, "rate": 44.0, "amount": 88.0},
    {"raw_name": "AASHIRVAAD ATTA 5KG", "name": "AASHIRVAAD ATTA", "category": "Grains & Bakery", "pack_size": 5, "qty": 1.0, "unit": "kg", "mrp": null, "rate": 295.0, "amount": 295.0},
    {"raw_name": "CURRY LEAVES KG", "name": "CURRY LEAVES", "category": "Produce", "pack_size": null, "qty": 0.25, "unit": "kg", "mrp": null, "rate": 80.0, "amount": 20.0}
  ],
  "net_amount": 403.0,
  "total_items": 3
}

EXAMPLE 2 (wrapped name below numbers)
Input:
Item Name   Qty   Rate   MRP   Amount
FREEDOM REFINED   3.00   175.00   175.00   525.00
SUNFLOWER
DOUBLEHORSEMOC1.00   88.00   100.00   88.00
ALL1/2KG
BILL TOTAL : 613.00

Output:
{
  "items": [
    {"raw_name": "FREEDOM REFINED SUNFLOWER", "name": "FREEDOM REFINED SUNFLOWER", "category": "Pantry & Condiments", "pack_size": null, "qty": 3.0, "unit": "pcs", "mrp": 175.0, "rate": 175.0, "amount": 525.0},
    {"raw_name": "DOUBLEHORSEMOC ALL1/2KG", "name": "DOUBLEHORSEMOC ALL", "category": "Other", "pack_size": 0.5, "qty": 1.0, "unit": "kg", "mrp": 100.0, "rate": 88.0, "amount": 88.0}
  ],
  "net_amount": 613.0,
  "total_items": 2
}"""
