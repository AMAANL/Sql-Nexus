import sqlite3

def init_db():
    conn = sqlite3.connect('report_builder.db')
    cursor = conn.cursor()

    # System tables
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        role TEXT NOT NULL
    )''')

    cursor.execute('''
    CREATE TABLE IF NOT EXISTS report_templates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        owner_user_id TEXT REFERENCES users(id),
        config TEXT NOT NULL,
        schedule TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )''')

    # Production Tables for Lab
    cursor.execute('''
    CREATE TABLE IF NOT EXISTS customers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT UNIQUE NOT NULL,
        tier TEXT DEFAULT 'Silver',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )''')

    cursor.execute('''
    CREATE TABLE IF NOT EXISTS orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer_id INTEGER REFERENCES customers(id),
        total_amount REAL NOT NULL,
        status TEXT DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )''')

    # Seed Data
    cursor.execute("INSERT OR IGNORE INTO users (id, username, role) VALUES ('1', 'admin', 'admin')")
    
    cursor.execute("INSERT OR IGNORE INTO customers (name, email, tier) VALUES ('Alice Smith', 'alice@lab.ai', 'Gold')")
    cursor.execute("INSERT OR IGNORE INTO customers (name, email, tier) VALUES ('Bob Jones', 'bob@lab.ai', 'Silver')")
    
    cursor.execute("INSERT OR IGNORE INTO orders (customer_id, total_amount, status) VALUES (1, 150.50, 'completed')")
    cursor.execute("INSERT OR IGNORE INTO orders (customer_id, total_amount, status) VALUES (1, 200.00, 'processing')")
    cursor.execute("INSERT OR IGNORE INTO orders (customer_id, total_amount, status) VALUES (2, 45.00, 'completed')")

    conn.commit()
    conn.close()
    print("SQLite database 'report_builder.db' initialized successfully.")

if __name__ == "__main__":
    init_db()
