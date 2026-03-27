import requests

try:
    with open('test_data.csv', 'rb') as f:
        files = {'file': f}
        # Assuming no auth token is required for upload, or we mock it.
        headers = {"Authorization": "Bearer TEST_TOKEN"}
        resp = requests.post('http://localhost:8000/datasets/upload', files=files, headers=headers)
        print("Upload status:", resp.status_code)
        try:
            print("Upload resp:", resp.json())
        except Exception:
            print("Upload text:", resp.text)
except Exception as e:
    print("Upload error:", e)

print("\n\n-------------")
# Schema
try:
    resp = requests.get('http://localhost:8000/schema', headers={"X-Mock-User": "admin"})
    print("Schema status:", resp.status_code)
    try:
        data = resp.json()
        print("Tables found:", [t['table_name'] for t in data.get('tables', [])])
    except Exception:
        print("Schema text:", resp.text)
except Exception as e:
    print("Schema error:", e)

print("\n\n-------------")
# Query preview
payload = {
  "base_table": "main.test_data",
  "selected_fields": [
    {"table": "main.test_data", "column": "name", "alias": "name"},
    {"table": "main.test_data", "column": "age", "alias": "age"}
  ],
  "limit": 10
}
try:
    resp = requests.post('http://localhost:8000/api/query/preview', json=payload)
    print("Query preview status:", resp.status_code)
    try:
        print("Query preview resp:", resp.json())
    except Exception:
        print("Query preview text:", resp.text)
except Exception as e:
     print("Query preview error:", e)
