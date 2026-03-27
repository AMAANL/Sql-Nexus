# Nexus | Analytics & Research Lab

Nexus is a production-grade, enterprise reporting and visual analytics platform powered by a portable SQLite data architecture. It allows users to execute raw, dynamic natural-language queries, visually build relational schemas, and mount Excel/CSV datasets into a fast, low-latency UI.

## 🚀 Key Features

* **Dynamic Schema Introspection:** Instantly map physical tables and foreign key relationships with an interactive Relational Graph system.
* **Neural Query Synthesizer:** Translate natural language (English) directly into complex SQL operations, aggregations, and data projections.
* **Dialect-Aware Architecture:** Fully optimized for zero-configuration, lightning-fast **SQLite** analysis. Drop in CSVs/Excel files and query them natively in seconds.
* **Risk Analyzer Engine:** Actively prevents dangerous operations (like unconstrained infinite scans) using intelligent telemetry heuristics before queries even ping the database engine.
* **Responsive Visual Action Center:** The visual query builder (`StitchBuilder`) supports drag-and-drop metrics, automated aggregation parsing, trend mappings, and mobile-friendly column stacking.
* **Premium UX/UI:** Constructed utilizing custom React components, Tailwind CSS styling, and Three.js for interactive landing experiences, ensuring maximum frontend fidelity.

## 📂 Project Structure

```bash
📦 Playground
 ┣ 📂 backend           # FastAPI backend ecosystem
 ┃ ┣ 📂 api             # RESTful endpoints
 ┃ ┣ 📂 models          # Pydantic schemas and database models
 ┃ ┣ 📂 services        # SQLite interaction, Python logic, query builders
 ┃ ┗ 📜 main.py         # App Entry Point
 ┃
 ┣ 📂 frontend          # React + Vite application
 ┃ ┣ 📂 src
 ┃ ┃ ┣ 📂 components    # Shell, Layout, and Widget abstractions
 ┃ ┃ ┣ 📂 pages         # Dashboards, Action Centers, and Lab Nodes
 ┃ ┃ ┗ 📂 lib           # UI utilities and Neural synthesis
 ┃ ┗ 📜 tailwind.config.js
 ┃
 ┣ 📜 index.html        # Enhanced Landing Experience (Three.js Engine)
 ┗ 📜 README.md         # Architecture blueprint
```

## 🛠 Quick Start (Local Deployment)

### 1. Initialize the AI Analysis Engine (Backend)

The backend handles the translation of UI operations into actionable SQLite transactions.

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env

# Spin up the Uvicorn engine
uvicorn main:app --reload
```

### 2. Mount the Visual Console (Frontend)

The frontend is an optimized Vite React Single-Page Application (SPA).

```bash
cd frontend
npm install
npm run dev
```

Navigate to `http://localhost:5173` to access the main operational interface or open `index.html` to experience the Three.js particle landing system!

## 🔥 How To Use the Platform
1. **Launch Console:** Click the main access point from `index.html` to enter the React app.
2. **Mount Nodes:** Using the `Action Center` (Builder), you can upload custom `CSV` or `XLSX` files into Volatile Memory. Nexus will ingest the data into a brand new SQLite relational map.
3. **Query Builder:** Drag elements from the Vector Schema into the Projection frame.
4. **Natural Text:** Alternatively, type a prompt like `"Show me the highest rows grouped by category"` into the Neural Query bar, and hit **Synthesize** to auto-fill the Logic Map. 
5. **Analyze Risk:** The onboard system will actively warn you if a query threatens platform stability (e.g. `HIGH Risk: Missing Limit Guard`).

---
Built seamlessly using Python, React, TailwindCSS, and raw SQLite power.
