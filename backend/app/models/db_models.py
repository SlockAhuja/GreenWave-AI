from datetime import datetime
from sqlalchemy import Column, Integer, String, Float, DateTime, Text, Boolean
from app.database import Base

class IntersectionModel(Base):
    __tablename__ = "intersections"

    id = Column(String(32), primary_key=True)  # e.g., "INT_1", "INT_2", "INT_3"
    name = Column(String(128), nullable=False)
    sequence_order = Column(Integer, nullable=False)
    distance_to_next_m = Column(Float, default=400.0)
    cycle_length = Column(Float, default=80.0)
    green_duration = Column(Float, default=45.0)
    yellow_duration = Column(Float, default=3.5)
    all_red_duration = Column(Float, default=2.0)
    offset_s = Column(Float, default=0.0)
    current_phase = Column(String(16), default="GREEN")  # GREEN, YELLOW, RED
    phase_time_remaining = Column(Float, default=45.0)
    queue_length = Column(Integer, default=0)
    vehicle_count = Column(Integer, default=0)
    avg_speed_kmh = Column(Float, default=38.5)
    density_vpm = Column(Float, default=22.0)  # vehicles per kilometer
    cross_street_queue = Column(Integer, default=0)
    pedestrian_waiting = Column(Boolean, default=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class SimulationRunModel(Base):
    __tablename__ = "simulation_runs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    scenario_name = Column(String(64), nullable=False)
    controller_type = Column(String(32), nullable=False)  # "FIXED_TIME" or "COORDINATED_GREENWAVE"
    total_vehicles = Column(Integer, default=0)
    completed_vehicles = Column(Integer, default=0)
    avg_travel_time_s = Column(Float, default=0.0)
    avg_wait_time_s = Column(Float, default=0.0)
    total_stops = Column(Integer, default=0)
    stops_per_vehicle = Column(Float, default=0.0)
    throughput_vph = Column(Float, default=0.0)
    max_queue_length = Column(Integer, default=0)
    total_potential_violations = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

class ViolationRecordModel(Base):
    __tablename__ = "violation_records"

    id = Column(Integer, primary_key=True, autoincrement=True)
    intersection_id = Column(String(32), nullable=False)
    timestamp = Column(DateTime, default=datetime.utcnow)
    vehicle_class = Column(String(32), default="car")
    speed_kmh = Column(Float, default=0.0)
    signal_state = Column(String(16), default="RED")
    confidence = Column(Float, default=0.85)
    stop_line_distance_m = Column(Float, default=0.0)
    status = Column(String(32), default="PENDING_REVIEW")  # PENDING_REVIEW, CONFIRMED_VIOLATION, DISMISSED
    evidence_image_path = Column(String(256), nullable=True)
    reviewer_notes = Column(Text, nullable=True)
    reviewed_at = Column(DateTime, nullable=True)

class TrafficMetricsHistoryModel(Base):
    __tablename__ = "traffic_metrics_history"

    id = Column(Integer, primary_key=True, autoincrement=True)
    timestamp = Column(DateTime, default=datetime.utcnow)
    intersection_id = Column(String(32), nullable=False)
    vehicle_count = Column(Integer, default=0)
    queue_length = Column(Integer, default=0)
    density_vpm = Column(Float, default=0.0)
    avg_speed_kmh = Column(Float, default=0.0)
    waiting_time_s = Column(Float, default=0.0)
