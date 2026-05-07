# torko

**Java Code Metrics Platform**

Turn any Java GitHub repository into rich, interactive code quality insights — across releases, modules, and classes.

## Features

- Analyse multiple releases of any Maven-based Java project
- Class-level OO metrics via CK: CBO, WMC, RFC, LCOM*, DIT, NOC, LOC, NOM, NOF, FanIn, FanOut
- Maven module structure tree
- Heatmap, trends, risk score, and drilldown views
- Async job pipeline with live progress polling

## Tech Stack

- **Backend:** FastAPI + SQLite (async, WAL mode)
- **Frontend:** React + TypeScript + Vite + TanStack Query + Nivo charts
- **Metrics tool:** CK 0.7.0

## Prerequisites

- Python 3.9+
- Node.js 18+
- Java 11+ (required to run CK)

## Setup

### 1. Clone the repo

```bash
git clone https://github.com/vector94/torko.git
cd torko
```

### 2. Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

Create a `.env` file in `backend/`:

```env
DB_PATH=/tmp/torko-data/torko.db
CK_JAR=/absolute/path/to/torko/backend/tools/ck.jar
WORK_DIR=/tmp/torko
```

Start the backend:

```bash
python3 -m uvicorn main:app --reload --port 8000
```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

The app will be available at **http://localhost:5173**

## Running the app (after initial setup)

**Tab 1 — Backend:**
```bash
cd backend
source .venv/bin/activate
python3 -m uvicorn main:app --reload --port 8000
```

**Tab 2 — Frontend:**
```bash
cd frontend
npm run dev
```

## Usage

1. Open the app and paste a GitHub repository URL (must be a public Maven Java project)
2. Select the release tags to analyse
3. Submit — progress is shown live while CK runs
4. Explore metrics across the Overview, Structure, Heatmap, Trends, and Risk Score views
