#!/usr/bin/env python3
"""Test script for Excel import endpoint."""
import urllib.request, json, io

# Login
req = urllib.request.Request(
    'http://localhost:8000/api/admin/auth/login',
    data=json.dumps({'username': 'admin', 'password': 'admin123'}).encode(),
    headers={'Content-Type': 'application/json'},
    method='POST'
)
with urllib.request.urlopen(req) as r:
    token = json.load(r)['access_token']
print(f'Token OK (first 20 chars): {token[:20]}...')

# Build multipart body
with open('/tmp/test_candidates.xlsx', 'rb') as f:
    file_data = f.read()

boundary = b'formboundary12345'
CRLF = b'\r\n'
body = io.BytesIO()
body.write(b'--' + boundary + CRLF)
body.write(b'Content-Disposition: form-data; name="file"; filename="test.xlsx"' + CRLF)
body.write(b'Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' + CRLF)
body.write(CRLF)
body.write(file_data)
body.write(CRLF)
body.write(b'--' + boundary + b'--' + CRLF)

req2 = urllib.request.Request(
    'http://localhost:8000/api/admin/candidates/import',
    data=body.getvalue(),
    headers={
        'Authorization': 'Bearer ' + token,
        'Content-Type': 'multipart/form-data; boundary=formboundary12345',
    },
    method='POST'
)
with urllib.request.urlopen(req2) as r:
    result = json.load(r)
print('Import result:', result)

# List candidates
req3 = urllib.request.Request(
    'http://localhost:8000/api/admin/candidates',
    headers={'Authorization': 'Bearer ' + token},
)
with urllib.request.urlopen(req3) as r:
    candidates = json.load(r)
print(f'Total candidates: {len(candidates)}')
for c in candidates[:3]:
    print(f"  - {c['full_name']} | birth={c.get('birth_date')} | room={c.get('room_name')} | attempt={c.get('attempt_number')} | grad={c.get('graduation_year')}")
