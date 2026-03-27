from sqlalchemy import create_engine, MetaData, Table, inspect
engine = create_engine('sqlite:///report_builder.db')
metadata = MetaData()
try:
    Table('users', metadata, autoload_with=engine, schema='main')
    print("Success with schema='main'")
except Exception as e:
    print(f"Error with schema='main': {e}")

try:
    Table('users', metadata, autoload_with=engine, schema=None)
    print("Success with schema=None")
except Exception as e:
    print(f"Error with schema=None: {e}")
