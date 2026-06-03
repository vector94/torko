# Torko

**Java Code Metrics Analysis Platform**

Torko turns any public Maven Java repository into interactive, release-by-release code quality insights. Point it at a GitHub repo, pick your release tags, and explore OO metrics across modules and classes through a set of purpose-built analysis views.

---

## Screenshots

**Home** — paste a GitHub repo URL, select release tags and metrics tools, and start the analysis.

![Home](assets/01-home.png)

---

**Overview** — module-level summary showing class count, LOC bar chart, and a drillable module table for the selected release.

![Overview](assets/02-overview.png)

---

**Heatmap** — colour-coded grid of every metric across all modules. Instantly reveals which modules stand out and which metrics drive the pattern.

![Heatmap](assets/03-heatmap.png)

---

**Trends** — track any metric across all analysed releases with one line per module. Shows how structural quality evolves over time.

![Trends](assets/04-trends.png)

---

**Correlation** — interactive scatter plot for any metric pair with Spearman, Kendall and Pearson coefficients computed on the fly.

![Correlation](assets/05-correlation.png)

---

**Risk Score** — composite maintainability ranking across all modules with adjustable metric weights, so you can focus remediation where it matters most.

![Risk Score](assets/06-risk-score.png)

---

## Views

| View | What it shows |
|------|---------------|
| **Overview** | Module-level summary table — LOC, classes, CBO, WMC, LCOM*, debt ratio |
| **Structure** | Maven module tree and class distribution |
| **Heatmap** | Colour-coded metric grid across all modules and releases |
| **Trends** | Line charts tracking any metric across selected releases |
| **Correlation** | Scatter plots and Spearman/Kendall/Pearson correlation for any metric pair |
| **Module Stats** | Deep-dive descriptive statistics for a single module |
| **Packages** | Package-level aggregation of class metrics |
| **Stats** | Population-level descriptive stats and outlier detection |
| **Risk Score** | Composite maintainability ranking with per-module breakdown |

---

## Features

- Analyse multiple releases of any public Maven Java project side by side
- Class-level OO metrics via CK 0.7.0: CBO, WMC, RFC, LCOM*, DIT, NOC, LOC, NOM, NOF, FanIn, FanOut
- Spearman, Kendall and Pearson correlations with Theil-Sen regression
- Shapiro-Wilk normality testing per metric
- SQALE debt ratio and composite risk scoring
- Async job pipeline with live progress polling
- SQLite backend — no external database required

---

## Tech Stack

- **Backend:** FastAPI + SQLite (async, WAL mode)
- **Frontend:** React + TypeScript + Vite + TanStack Query + Nivo charts
- **Metrics:** CK 0.7.0, CKJM

---

## Prerequisites

- Python 3.9+
- Node.js 18+
- Java 11+ (required to run CK)

---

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

---

## Running (after initial setup)

**Tab 1 — Backend:**
```bash
cd backend && source .venv/bin/activate
python3 -m uvicorn main:app --reload --port 8000
```

**Tab 2 — Frontend:**
```bash
cd frontend && npm run dev
```

---

## Usage

1. Open **http://localhost:5173** and paste a public GitHub repository URL (Maven Java project)
2. Select the release tags you want to analyse
3. Submit — CK runs in the background with live progress updates
4. Explore results across the nine analysis views listed above
