#!/usr/bin/env python3
"""Test header detection logic without network."""
import unicodedata

def _normalize(s: str) -> str:
    if not s:
        return ""
    normalized = unicodedata.normalize("NFKC", s)
    return normalized.strip().lower()

def _strip_accents(s: str) -> str:
    nfd = unicodedata.normalize("NFD", s)
    return "".join(c for c in nfd if unicodedata.category(c) != "Mn")

def _match_header(header_raw: str) -> str | None:
    h = _normalize(header_raw)
    h_plain = _strip_accents(h).replace(" ", "").replace("/", "").replace("(", "").replace(")", "").replace("-", "")
    
    patterns = [
        ("cccd", ["cccd"]),
        ("full_name", ["hoten", "hovaten"]),
        ("birth_date", ["ngaysinh", "dob", "birthday"]),
        ("faculty", ["donvi", "unit"]),
        ("graduation_year", ["namtotnghiep", "namtn", "yeargrad"]),
        ("class_name", ["nganh", "major"]),
        ("target_group", ["doituong", "object", "category"]),
        ("attempt_number", ["landuthi", "lanthi", "attempt"]),
        ("room_name", ["phong", "room"]),
        ("student_id", ["mssv", "masv", "studentid"]),
    ]
    
    for field, keywords in patterns:
        for kw in keywords:
            if kw in h_plain:
                return field
    return None

# Simulate the actual headers from the Excel file (as reported by openpyxl)
test_headers = [
    'CCCD/Họ̣ chiéu',   # col 0 - cccd
    'Họ̣ tén',           # col 1 - full_name
    'Ngày sinh (YYYY-MM-DD)',  # col 2 - birth_date
    'Dơn vị̣',           # col 3 - faculty
    'Năm tót nghiẹ̣p',  # col 4 - graduation_year
    'Ngành',             # col 5 - class_name
    'D́ói tưọ̣ng',      # col 6 - target_group
    'Làn dự̣ thi',      # col 7 - attempt_number
    'Phòng',             # col 8 - room_name
]

print("Header matching results:")
for i, h in enumerate(test_headers):
    n = _normalize(h)
    plain = _strip_accents(n).replace(" ", "").replace("/", "").replace("(", "").replace(")", "").replace("-", "")
    field = _match_header(h)
    print(f"  col {i}: [{h}] -> plain=[{plain}] -> field={field}")
