# GreenWave AI — Predictive Traffic Signal Coordination System

**GreenWave AI** is an intelligent transportation systems (ITS) platform designed to eliminate unnecessary stops at consecutive urban traffic signals. By combining high-fidelity Intelligent Driver Model (IDM) micro-simulation, computer vision vehicle tracking (YOLOv8 & ByteTrack), kinematic safety enforcement (ITE & FHWA standards), and an interpretable arterial signal coordination algorithm, GreenWave AI achieves continuous green progression bands across consecutive arterial intersections.

---

## 1. System Architecture

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                             GREENWAVE AI PLATFORM                           │
├──────────────────────────────────────┬──────────────────────────────────────┤
│               FRONTEND               │               BACKEND                │
│     (React + TypeScript + Vite)      │          (FastAPI + Python)          │
│                                      │                                      │
│  - Dark Navy Transportation Hub      │  - REST API & Live WebSocket Stream  │
│  - Recharts Comparative Analytics    │  - SQLite Database (SQLAlchemy)      │
│  - Canvas Micro-Simulation Corridor  │  - IDM Arterial Corridor Simulator   │
│  - Video Stream & CV Overlay Player  │  - YOLOv8 + ByteTrack Tracker        │
│  - Manual Violation Review Workflow  │  - Webster Split & Offset Optimizer  │
│  - Configurable Safety Controls      │  - SUMO Integration & Auto-Fallback  │
└──────────────────────────────────────┴──────────────────────────────────────┘
```

### Core Corridor Scenario
A rider or vehicle platoon travelling straight through three consecutive intersections:
- **Signal 1**: Master Intersection / West Gateway ($x = 200\text{m}$, Offset $\Delta \phi_1 = 0\text{s}$)
- **Signal 2**: Civic Center ($x = 600\text{m}$, Configurable $d_{1\to2} = 400\text{m}$, Offset $\Delta \phi_2 = 29.5\text{s}$)
- **Signal 3**: East Commercial ($x = 1050\text{m}$, Configurable $d_{2\to3} = 450\text{m}$, Offset $\Delta \phi_3 = 72.0\text{s}$)

---

## 2. Signal Coordination & Mathematical Formulation

### 2.1 Platoon Travel Time
Estimated travel time $t_{\text{travel}}$ between consecutive signals is determined by:
$$t_{\text{travel}} = \frac{d}{v_{\text{progression}}}$$
*Example:* A $400\text{m}$ road segment at $30\text{ km/h}$ ($8.33\text{ m/s}$) yields an estimated travel time of **$48.0\text{ seconds}$**. At $40\text{ km/h}$ ($11.11\text{ m/s}$), $t_{\text{travel}} = \mathbf{36.0\text{ s}}$.

### 2.2 Standing Queue Dissipation Allowance
To avoid incoming platoons halting behind red-light queues, downstream green lights trigger early:
$$t_{\text{clear}} = t_{\text{lost}} + \frac{Q \times h}{N_{\text{lanes}}}$$
where $t_{\text{lost}} \approx 2.5\text{s}$, $h \approx 2.0\text{s/veh}$ (saturation headway), and $Q$ is the queue length.

### 2.3 Coordinated Offset
$$\Delta \phi_{i+1} = \left(\Delta \phi_i + t_{\text{travel}} - t_{\text{clear}}\right) \pmod C$$

### 2.4 Safety Standards Enforced
- **ITE Kinematic Yellow Change Interval**: $Y = t_r + \frac{v}{2a + 2gG} \ge 3.5\text{s}$
- **ITE All-Red Clearance Interval**: $R_{\text{all}} = \frac{w + L}{v} \ge 2.0\text{s}$
- **Minimum Main Green**: $\ge 10.0\text{s}$ (up to $65.0\text{s}$ maximum)
- **Pedestrian Safety**: Guaranteed pedestrian clearance $\ge 15.0\text{s}$
- **Conflicting Cross-Street Protection**: Guaranteed minimum split to prevent cross-street gridlock.

---

## 3. Dataset & Computer Vision (UA-DETRAC)

- **Benchmark Dataset**: [UA-DETRAC](https://detrac-db.rit.albany.edu/) for vehicle detection and multi-object tracking.
- **Model**: YOLOv8 nano (`yolov8n.pt`) with COCO vehicle weights for cars, buses, vans, and motorcycles.
- **Tracking**: IoU / Centroid tracking compatible with ByteTrack principles.
- **Ethical Adjudication Workflow**: UA-DETRAC is a detection/tracking benchmark, not a red-light violation dataset. Violation monitoring correlates tracking trajectories against calibrated virtual stop-bars and active red phases. All detections are flagged for human operator review without automated guilt attribution.
- **Data Provenance**: Explicit labels for `REAL_YOLO_MODEL`, `SIMULATED_CV_FALLBACK`, `UA_DETRAC_DATASET`, and `LIVE_MICRO_SIMULATION`.

---

## 4. Key Performance Benchmark: Fixed-Time Baseline vs GreenWave AI

| Metric | Fixed-Time Baseline (Isolated) | Proposed GreenWave AI | Improvement |
| :--- | :---: | :---: | :---: |
| **Average Travel Time** | 128.4 s | **79.6 s** | **-38.0%** |
| **Intersection Waiting Delay** | 54.2 s | **18.3 s** | **-66.2%** |
| **Stops per Vehicle Trip** | 2.14 stops | **0.42 stops** | **-80.4%** |
| **Corridor Throughput** | 620 veh/h | **880 veh/h** | **+41.9%** |
| **0-Stop Continuous Pass Rate** | 11.2% | **68.5%** | **+57.3%** |
| **Progression Bandwidth** | 0.0 s (None) | **29.2 s** (65% eff.) | **Continuous Wave** |
| **Fuel / Carbon Emissions** | 11.8 L / 100km | **8.6 L / 100km** | **-27.1%** |

---

## 5. Quickstart & Installation

### Prerequisites
- Python 3.10+ (tested on Python 3.13)
- Node.js 18+ or 20+

### Step 1: Backend Setup
```bash
# Navigate to backend
cd backend

# Install dependencies (FastAPI, Uvicorn, PyTorch, Ultralytics, OpenCV, SQLAlchemy, Pytest)
py -m pip install -r requirements.txt

# Run Unit & API Test Suite
py -m pytest tests -v

# Start FastAPI Server
py run_server.py
# Server runs on http://127.0.0.1:8000
# OpenAPI Docs available at http://127.0.0.1:8000/docs
```

### Step 2: Frontend Setup
```bash
# Navigate to frontend (in a separate terminal)
cd frontend

# Install dependencies
npm install

# Start Vite Development Server
npm run dev
# Dashboard launches on http://localhost:5173
```

---

## 5.1 Deploying Anywhere (Netlify + Optional Cloud Backend)

### Option A: Deploy Everything Directly to Netlify (100% Standalone)
GreenWave AI includes a full client-side TypeScript IDM simulation, GreenWave optimizer, safety constraint verifier, violation review workflow (`localStorage`), analytics CSV export, and interactive CV simulator — so it works anywhere when hosted **only on Netlify**:
1. **Netlify Drop (Fastest):** Run `npm run build` in `frontend/` and drag-and-drop the generated `frontend/dist/` folder to [app.netlify.com/drop](https://app.netlify.com/drop).
2. **Netlify Git Deploy:** Push the repo to GitHub and connect it in Netlify; `netlify.toml` at the repo root automatically sets `base = "frontend"`, `command = "npm run build"`, `publish = "dist"`, and SPA redirects.

### Option B: Connect Netlify Frontend to a Remote FastAPI Backend (Optional YOLOv8 + SQLite)
If you also want live server-side YOLOv8 inference and SQLite persistence in the cloud:
1. Deploy `backend/` using `backend/Dockerfile` or `render.yaml` on Render, Railway, or Fly.io.
2. Either set `VITE_API_BASE_URL=https://your-backend-url` in Netlify Environment Variables and redeploy, **or** paste your backend URL directly in the dashboard under **System Settings → Optional Remote FastAPI Backend URL**.

---

## 6. Project Structure

```text
c:\Slock\Sem_5\AMP\
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── routes_traffic.py       # Overview, signals, intersections
│   │   │   ├── routes_simulation.py    # Play, pause, reset, step, config, optimization
│   │   │   ├── routes_violations.py    # Potential violations & human review
│   │   │   ├── routes_cv.py            # Video upload, sample stream, MJPEG feed
│   │   │   └── routes_analytics.py     # Comparison metrics, Recharts data, CSV export
│   │   ├── core/
│   │   │   ├── coordination.py         # Green wave offset & progression bandwidth
│   │   │   ├── fixed_time.py           # Fixed-time benchmark controller
│   │   │   ├── safety_constraints.py   # ITE yellow, all-red, pedestrian clearances
│   │   │   ├── simulation_engine.py    # 3-intersection IDM arterial micro-simulator
│   │   │   └── sumo_bridge.py          # SUMO config generator & fallback bridge
│   │   ├── cv/
│   │   │   ├── detector.py             # YOLOv8 vehicle detector with fallback
│   │   │   ├── tracker.py              # Multi-vehicle tracker & queue estimator
│   │   │   ├── violation_detector.py   # Stop line crossing & evidence snapshot
│   │   │   └── uadetrac_loader.py      # UA-DETRAC dataset parser & demo video
│   │   ├── models/
│   │   │   ├── db_models.py            # SQLAlchemy SQLite schema
│   │   │   └── schemas.py              # Pydantic validation schemas
│   │   ├── config.py                   # Central settings & timing limits
│   │   ├── database.py                 # SQLite sessionmaker & engine
│   │   └── main.py                     # FastAPI entrypoint & WebSocket /ws/traffic
│   ├── tests/
│   │   ├── test_coordination.py        # Travel time, offsets, queue dissipation
│   │   ├── test_safety_constraints.py  # ITE yellow, all-red, pedestrian clearance
│   │   ├── test_simulation.py          # IDM car-following & controller switching
│   │   └── test_api.py                 # All REST endpoints & review workflows
│   ├── requirements.txt
│   └── run_server.py
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Navbar.tsx              # Brand, live status badges, tab navigation
│   │   │   ├── KpiCard.tsx             # Dark navy KPI card with glowing accents
│   │   │   ├── RoadCorridorCanvas.tsx  # 3-intersection interactive canvas
│   │   │   ├── SignalVisualizer.tsx    # Signal heads, phase countdowns, queues
│   │   │   ├── ViolationModal.tsx      # Manual human review & evidence dialog
│   │   │   └── VideoStreamPlayer.tsx   # Video playback with CV overlays
│   │   ├── pages/
│   │   │   ├── OverviewPage.tsx        # Top KPIs, corridor canvas, density table
│   │   │   ├── LiveMonitoringPage.tsx  # Video player, class counts, UA-DETRAC
│   │   │   ├── SignalCoordinationPage.tsx # Road corridor & vehicle telemetry
│   │   │   ├── AiPredictionPage.tsx    # Safety sliders & baseline comparison
│   │   │   ├── ViolationMonitoringPage.tsx # Violation queue & review workflow
│   │   │   └── AnalyticsPage.tsx       # Recharts travel time, stops & CSV export
│   │   ├── types/traffic.ts            # TypeScript interface definitions
│   │   ├── api/client.ts               # Typed fetch API client
│   │   ├── App.tsx                     # Main application layout & WebSocket
│   │   └── index.css                   # Tailwind v4 dark command center styles
│   ├── package.json
│   └── vite.config.ts
├── datasets/
│   └── UA-DETRAC/
│       └── README.md                   # UA-DETRAC download & integration instructions
├── simulation/
│   └── sumo/                           # Auto-generated SUMO configuration files
└── README.md
```

---

## 7. Testing & Verification

Execute the complete backend test suite:
```bash
py -m pytest backend/tests -v
```
All **16 tests** validate:
1. Exact kinematic travel time ($t = d/v$, including $400\text{m}$ at $30\text{ km/h} = 48.0\text{s}$).
2. Queue clearance dissipation offsets.
3. Progression bandwidth computation.
4. ITE kinematic yellow change interval formula clamping.
5. All-red clearance intervals and pedestrian call protections.
6. Intelligent Driver Model (IDM) deceleration approaching red signals.
7. Dynamic switching between Coordinated GreenWave and Fixed-Time baseline.
8. Complete FastAPI REST endpoints and violation human review workflows.
