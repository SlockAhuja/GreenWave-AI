import asyncio
import json
from datetime import datetime, timedelta
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import settings
from app.database import engine, Base, SessionLocal
from app.models.db_models import IntersectionModel, SimulationRunModel, ViolationRecordModel
from app.api import (
    traffic_router,
    simulation_router,
    violations_router,
    cv_router,
    analytics_router,
    hardware_router
)
from app.core.simulation_engine import corridor_sim
from app.cv.uadetrac_loader import uadetrac_loader

# Create database tables
Base.metadata.create_all(bind=engine)

def seed_initial_records():
    db = SessionLocal()
    try:
        # Seed initial simulation runs if empty
        if db.query(SimulationRunModel).count() == 0:
            runs = [
                SimulationRunModel(
                    scenario_name="BALANCED_TRAFFIC",
                    controller_type="FIXED_TIME",
                    total_vehicles=85,
                    completed_vehicles=80,
                    avg_travel_time_s=128.4,
                    avg_wait_time_s=54.2,
                    total_stops=171,
                    stops_per_vehicle=2.14,
                    throughput_vph=620.0,
                    max_queue_length=11,
                    total_potential_violations=4,
                    created_at=datetime.utcnow() - timedelta(hours=2)
                ),
                SimulationRunModel(
                    scenario_name="BALANCED_TRAFFIC",
                    controller_type="COORDINATED_GREENWAVE",
                    total_vehicles=90,
                    completed_vehicles=88,
                    avg_travel_time_s=79.6,
                    avg_wait_time_s=18.3,
                    total_stops=37,
                    stops_per_vehicle=0.42,
                    throughput_vph=880.0,
                    max_queue_length=5,
                    total_potential_violations=1,
                    created_at=datetime.utcnow() - timedelta(hours=1)
                ),
                SimulationRunModel(
                    scenario_name="MORNING_RUSH",
                    controller_type="COORDINATED_GREENWAVE",
                    total_vehicles=115,
                    completed_vehicles=110,
                    avg_travel_time_s=83.2,
                    avg_wait_time_s=21.0,
                    total_stops=52,
                    stops_per_vehicle=0.47,
                    throughput_vph=920.0,
                    max_queue_length=6,
                    total_potential_violations=2,
                    created_at=datetime.utcnow() - timedelta(minutes=30)
                )
            ]
            db.add_all(runs)

        # Seed initial violation records for human review workflow demonstration
        if db.query(ViolationRecordModel).count() == 0:
            violations = [
                ViolationRecordModel(
                    intersection_id="INT_2",
                    timestamp=datetime.utcnow() - timedelta(minutes=14),
                    vehicle_class="car",
                    speed_kmh=43.5,
                    signal_state="RED",
                    confidence=0.92,
                    stop_line_distance_m=1.8,
                    status="PENDING_REVIEW",
                    reviewer_notes="Crossed stop line 0.6s after red phase commenced. Sensor confidence high."
                ),
                ViolationRecordModel(
                    intersection_id="INT_1",
                    timestamp=datetime.utcnow() - timedelta(minutes=48),
                    vehicle_class="motorcycle",
                    speed_kmh=36.0,
                    signal_state="RED",
                    confidence=0.86,
                    stop_line_distance_m=2.1,
                    status="CONFIRMED_VIOLATION",
                    reviewer_notes="Confirmed by traffic officer #402. Clear red light transgression."
                ),
                ViolationRecordModel(
                    intersection_id="INT_3",
                    timestamp=datetime.utcnow() - timedelta(hours=1, minutes=12),
                    vehicle_class="van",
                    speed_kmh=18.2,
                    signal_state="RED",
                    confidence=0.68,
                    stop_line_distance_m=0.3,
                    status="DISMISSED",
                    reviewer_notes="Dismissed on review: vehicle halted bumper on line during yellow-red transition."
                )
            ]
            db.add_all(violations)

        db.commit()
    except Exception as e:
        db.rollback()
        print(f"Error seeding initial records: {e}")
    finally:
        db.close()

seed_initial_records()

# Pre-generate sample video file in background if needed
uadetrac_loader.ensure_sample_video_exists()

# Initialize FastAPI App
app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="GreenWave AI - Predictive Traffic Signal Coordination System for Urban Arterials"
)

# CORS
cors_origins = [o.strip() for o in settings.CORS_ORIGINS.split(",") if o.strip()] or ["*"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials="*" not in cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def verify_edge_token(request: Request, call_next):
    """Protect hardware & live webcam endpoints when EDGE_API_TOKEN is configured."""
    token = settings.EDGE_API_TOKEN.strip()
    path = request.url.path
    if token and (path.startswith("/api/hardware") or path.startswith("/api/cv/webcam")):
        auth = request.headers.get("Authorization", "")
        x_token = request.headers.get("X-Edge-Token", "")
        if auth != f"Bearer {token}" and x_token != token:
            return JSONResponse(status_code=401, content={"detail": "Edge authentication required"})
    return await call_next(request)

# Include Routers
app.include_router(traffic_router, prefix=settings.API_PREFIX)
app.include_router(simulation_router, prefix=settings.API_PREFIX)
app.include_router(violations_router, prefix=settings.API_PREFIX)
app.include_router(cv_router, prefix=settings.API_PREFIX)
app.include_router(analytics_router, prefix=settings.API_PREFIX)
app.include_router(hardware_router, prefix=settings.API_PREFIX)

@app.get("/")
def root_info():
    return {
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "status": "ONLINE",
        "health": "/api/health",
        "docs": "/docs",
        "websocket": "/ws/traffic"
    }

@app.get("/api/health")
def health_check():
    return {
        "status": "HEALTHY",
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "timestamp": datetime.utcnow().isoformat(),
        "database": "CONNECTED",
        "simulation_engine": "ACTIVE",
        "active_controller": corridor_sim.config.controller_type,
        "corridor_intersections": len(corridor_sim.intersections)
    }

# Live WebSocket for Corridor Stream
class ConnectionManager:
    def __init__(self):
        self.active_connections: list[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)

    async def broadcast_state(self, state_dict: dict):
        for connection in list(self.active_connections):
            try:
                await connection.send_text(json.dumps(state_dict))
            except Exception:
                self.disconnect(connection)

ws_manager = ConnectionManager()

@app.websocket("/ws/traffic")
async def websocket_traffic_endpoint(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        while True:
            state = corridor_sim.get_corridor_state().model_dump(mode="json")
            await websocket.send_text(json.dumps(state))
            await asyncio.sleep(0.2)
    except (WebSocketDisconnect, ConnectionResetError, asyncio.CancelledError):
        pass
    except Exception:
        pass
    finally:
        ws_manager.disconnect(websocket)
