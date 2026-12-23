from datetime import datetime
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field

# Signal & Intersection
class IntersectionBase(BaseModel):
    id: str
    name: str
    sequence_order: int
    distance_to_next_m: float
    cycle_length: float
    green_duration: float
    yellow_duration: float
    all_red_duration: float
    offset_s: float
    current_phase: str
    phase_time_remaining: float
    queue_length: int
    vehicle_count: int
    avg_speed_kmh: float
    density_vpm: float
    cross_street_queue: int
    pedestrian_waiting: bool

class IntersectionResponse(IntersectionBase):
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class SignalStatus(BaseModel):
    intersection_id: str
    phase: str  # GREEN, YELLOW, RED
    time_remaining: float
    cycle_length: float
    offset_s: float
    green_duration: float
    yellow_duration: float
    all_red_duration: float

# Vehicle & Corridor Live Simulation State
class VehicleLiveState(BaseModel):
    id: str
    vehicle_class: str  # car, bus, van, motorcycle
    position_m: float
    speed_kmh: float
    target_speed_kmh: float
    acceleration_mps2: float
    lane: int
    is_stopped: bool
    stops_count: int
    wait_time_s: float
    entry_time_s: float
    passed_s1: bool
    passed_s2: bool
    passed_s3: bool
    is_completed: bool

class CorridorLiveState(BaseModel):
    timestamp: float
    simulation_running: bool
    simulation_time_s: float
    controller_type: str  # "COORDINATED_GREENWAVE" or "FIXED_TIME"
    scenario_name: str
    signals: List[SignalStatus]
    vehicles: List[VehicleLiveState]
    active_vehicle_count: int
    completed_vehicle_count: int
    total_stops: int
    avg_travel_time_s: float
    avg_wait_time_s: float
    throughput_vph: float
    total_potential_violations: int
    progression_bandwidth_s: float
    data_source_mode: str  # "LIVE_MICRO_SIMULATION", "UA_DETRAC_VIDEO", "CAMERA_FEED"

# Optimization
class OptimizationConstraints(BaseModel):
    min_green_s: float = Field(default=10.0, ge=5.0, le=30.0)
    max_green_s: float = Field(default=65.0, ge=30.0, le=120.0)
    yellow_change_s: float = Field(default=3.5, ge=3.0, le=6.0)
    all_red_s: float = Field(default=2.0, ge=1.0, le=5.0)
    min_pedestrian_clearance_s: float = Field(default=15.0, ge=10.0, le=30.0)
    target_progression_speed_kmh: float = Field(default=40.0, ge=20.0, le=80.0)
    cycle_length_s: float = Field(default=80.0, ge=45.0, le=150.0)

class IntersectionOptimizationPlan(BaseModel):
    intersection_id: str
    name: str
    distance_from_s1_m: float
    travel_time_from_s1_s: float
    recommended_offset_s: float
    baseline_offset_s: float
    optimized_green_s: float
    baseline_green_s: float
    queue_clearance_allowance_s: float
    pedestrian_safe: bool
    all_red_safe: bool

class OptimizationResult(BaseModel):
    timestamp: datetime
    corridor_length_m: float
    progression_speed_kmh: float
    cycle_length_s: float
    progression_bandwidth_s: float
    bandwidth_efficiency_percent: float
    intersections: List[IntersectionOptimizationPlan]
    predicted_wait_reduction_percent: float
    predicted_stop_reduction_percent: float
    predicted_fuel_savings_percent: float
    notes: List[str]

# Simulation Control
class SimulationConfig(BaseModel):
    controller_type: str = "COORDINATED_GREENWAVE"  # or "FIXED_TIME"
    scenario: str = "BALANCED_TRAFFIC"  # MORNING_RUSH, BALANCED_TRAFFIC, CONGESTED_PLATOON
    inflow_rate_vph: float = 720.0
    cross_street_inflow_vph: float = 240.0
    distance_s1_s2_m: float = 400.0
    distance_s2_s3_m: float = 450.0
    speed_limit_kmh: float = 40.0
    speed_factor: float = 1.0  # 1x, 2x, 5x

# Violations
class ViolationResponse(BaseModel):
    id: int
    intersection_id: str
    timestamp: datetime
    vehicle_class: str
    speed_kmh: float
    signal_state: str
    confidence: float
    stop_line_distance_m: float
    status: str
    evidence_image_path: Optional[str] = None
    reviewer_notes: Optional[str] = None
    reviewed_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class ViolationUpdate(BaseModel):
    status: str  # "CONFIRMED_VIOLATION", "DISMISSED", "PENDING_REVIEW"
    reviewer_notes: Optional[str] = None

# Analytics
class AnalyticsSummary(BaseModel):
    total_simulations: int
    greenwave_runs: int
    fixed_time_runs: int
    comparison: Dict[str, Any]
    hourly_trends: List[Dict[str, Any]]
    stops_distribution: Dict[str, Any]
    intersection_stats: List[Dict[str, Any]]
    recent_violations: List[ViolationResponse]

# Overview
class OverviewStats(BaseModel):
    total_vehicles_detected: int
    active_vehicles_on_corridor: int
    average_waiting_time_s: float
    estimated_travel_time_s: float
    total_stops_recorded: int
    stops_per_vehicle: float
    total_potential_violations: int
    active_controller: str
    data_source_mode: str
    operating_status: str
    intersections: List[IntersectionResponse]

class TrafficEventSchema(BaseModel):
    id: str
    timestamp: str
    type: str  # "PLATOON_PROGRESSION", "GREENWAVE_PASS", "QUEUE_ALERT", "VIOLATION_TRIGGER", "OFFSET_SYNC"
    title: str
    description: str
    intersection_id: Optional[str] = None
    severity: str = "info"  # "info", "success", "warning", "error"

class SystemSettingsSchema(BaseModel):
    cycle_length_s: float = 80.0
    speed_limit_kmh: float = 40.0
    distance_s1_s2_m: float = 400.0
    distance_s2_s3_m: float = 450.0
    min_green_s: float = 10.0
    max_green_s: float = 65.0
    yellow_change_s: float = 3.5
    all_red_s: float = 2.0
    min_pedestrian_clearance_s: float = 15.0
    default_controller: str = "COORDINATED_GREENWAVE"
    simulation_speed_factor: float = 1.0
    yolo_model_name: str = "yolov8n.pt"
    is_yolo_loaded: bool = True
    dataset_directory: str = ""
    is_dataset_installed: bool = False

