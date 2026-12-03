import re
from datetime import datetime


def find_date(rows: list[str]) -> str | None:
    for row in rows:
        m = re.search(r"\d{1,2}[/-]\d{1,2}[/-]\d{2,4}", row)
        if m:
            raw = m.group().replace("-", "/")
            for fmt in ("%d/%m/%Y", "%d/%m/%y"):
                try:
                    return datetime.strptime(raw, fmt).date().isoformat()
                except ValueError:
                    pass
            return raw
    return None
