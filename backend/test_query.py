import requests

table_name = "test_data_30e63846"

payload = {
  "base_table": f"main.{table_name}",
  "selected_fields": [
    {"table": f"main.{table_name}", "column": "name", "alias": "name"},
    {"table": f"main.{table_name}", "column": "age", "alias": "age"}
  ],
  "limit": 10
}
try:
    resp = requests.post('http://localhost:8000/query/execute', json=payload, headers={"X-Mock-User": "admin"})
    print("Query execute status:", resp.status_code)
    try:
        print("Query execute resp:", resp.json())
    except Exception:
        print("Query execute text:", resp.text)
except Exception as e:
     print("Query execute error:", e)
