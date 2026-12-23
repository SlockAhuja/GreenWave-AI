export interface Intersection {
  id: string;
  name: string;
  sequence_order: number;
  distance_to_next_m: number;
  cycle_length: number;
  green_duration: number;
  yellow_duration: number;
  all_red_duration: number;
  offset_s: number;
  current_phase: 'GREEN' | 'YELLOW' | 'RED';
  phase_time_remaining: number;
  queue_length: number;
  vehicle_count: number;
  avg_speed_kmh: number;
  density_vpm: number;
  cross_street_queue: number;
  pedestrian_waiting: boolean;
  updated_at?: string;
}

export interface SignalStatus {
  intersection_id: string;
  phase: 'GREEN' | 'YELLOW' | 'RED';
  time_remaining: number;
  cycle_length: number;
  offset_s: number;
  green_duration: number;
  yellow_duration: number;
  all_red_duration: number;
}

export interface VehicleLiveState {
  id: string;
  vehicle_class: 'car' | 'bus' | 'van' | 'motorcycle';
  position_m: number;
  speed_kmh: number;
  target_speed_kmh: number;
  acceleration_mps2: number;
  lane: number;
  is_stopped: boolean;
  stops_count: number;
  wait_time_s: number;
  entry_time_s: number;
  passed_s1: boolean;
  passed_s2: boolean;
  passed_s3: boolean;
  is_completed: boolean;
}

export interface CorridorLiveState {
  timestamp: number;
  simulation_running: boolean;
  simulation_time_s: number;
  controller_type: 'COORDINATED_GREENWAVE' | 'FIXED_TIME';
  scenario_name: string;
  signals: SignalStatus[];
  vehicles: VehicleLiveState[];
  active_vehicle_count: number;
  completed_vehicle_count: number;
  total_stops: number;
  avg_travel_time_s: number;
  avg_wait_time_s: number;
  throughput_vph: number;
  total_potential_violations: number;
  progression_bandwidth_s: number;
  data_source_mode: string;
}

export interface SimulationConfig {
  controller_type: 'COORDINATED_GREENWAVE' | 'FIXED_TIME';
  scenario: string;
  inflow_rate_vph?: number;
  cross_street_inflow_vph?: number;
  distance_s1_s2_m: number;
  distance_s2_s3_m: number;
  speed_limit_kmh: number;
  speed_factor: number;
}

export interface OptimizationConstraints {
  min_green_s: number;
  max_green_s: number;
  yellow_change_s: number;
  all_red_s: number;
  min_pedestrian_clearance_s: number;
  target_progression_speed_kmh: number;
  cycle_length_s: number;
}

export interface IntersectionOptimizationPlan {
  intersection_id: string;
  name: string;
  distance_from_s1_m: number;
  travel_time_from_s1_s: number;
  recommended_offset_s: number;
  baseline_offset_s: number;
  optimized_green_s: number;
  baseline_green_s: number;
  queue_clearance_allowance_s: number;
  pedestrian_safe: boolean;
  all_red_safe: boolean;
}

export interface OptimizationResult {
  timestamp: string;
  corridor_length_m: number;
  progression_speed_kmh: number;
  cycle_length_s: number;
  progression_bandwidth_s: number;
  bandwidth_efficiency_percent: number;
  intersections: IntersectionOptimizationPlan[];
  predicted_wait_reduction_percent: number;
  predicted_stop_reduction_percent: number;
  predicted_fuel_savings_percent: number;
  notes: string[];
}

export interface ViolationRecord {
  id: number;
  intersection_id: string;
  timestamp: string;
  vehicle_class: string;
  speed_kmh: number;
  signal_state: string;
  confidence: number;
  stop_line_distance_m: number;
  status: 'PENDING_REVIEW' | 'CONFIRMED_VIOLATION' | 'DISMISSED';
  evidence_image_path?: string;
  reviewer_notes?: string;
  reviewed_at?: string;
}

export interface OverviewStats {
  total_vehicles_detected: number;
  active_vehicles_on_corridor: number;
  average_waiting_time_s: number;
  estimated_travel_time_s: number;
  total_stops_recorded: number;
  stops_per_vehicle: number;
  total_potential_violations: number;
  active_controller: string;
  data_source_mode: string;
  operating_status: string;
  intersections: Intersection[];
}

export interface AnalyticsSummary {
  total_simulations: number;
  greenwave_runs: number;
  fixed_time_runs: number;
  comparison: {
    fixed_time: {
      controller: string;
      avg_travel_time_s: number;
      avg_wait_time_s: number;
      stops_per_vehicle: number;
      throughput_vph: number;
      fuel_consumption_liters_per_100km: number;
      stops_probability_percent: number;
    };
    greenwave: {
      controller: string;
      avg_travel_time_s: number;
      avg_wait_time_s: number;
      stops_per_vehicle: number;
      throughput_vph: number;
      fuel_consumption_liters_per_100km: number;
      stops_probability_percent: number;
    };
    improvements: {
      travel_time_reduction_percent: number;
      waiting_time_reduction_percent: number;
      stops_reduction_percent: number;
      throughput_increase_percent: number;
      fuel_emissions_reduction_percent: number;
    };
  };
  hourly_trends: Array<{
    hour: string;
    baseline_travel_time: number;
    greenwave_travel_time: number;
    baseline_stops: number;
    greenwave_stops: number;
  }>;
  stops_distribution: {
    greenwave: { zero_stops_percent: number; one_stop_percent: number; two_plus_stops_percent: number };
    baseline_fixed: { zero_stops_percent: number; one_stop_percent: number; two_plus_stops_percent: number };
  };
  intersection_stats: Array<{
    id: string;
    name: string;
    avg_queue: number;
    max_queue: number;
    avg_delay_s: number;
    compliance_rate_percent: number;
  }>;
  recent_violations: ViolationRecord[];
}

export interface TrafficEvent {
  id: string;
  timestamp: string;
  type: 'PLATOON_PROGRESSION' | 'GREENWAVE_PASS' | 'QUEUE_ALERT' | 'VIOLATION_TRIGGER' | 'OFFSET_SYNC' | 'CONFIG_CHANGE';
  title: string;
  description: string;
  intersection_id?: string;
  severity: 'info' | 'success' | 'warning' | 'error';
}

export interface SystemSettings {
  cycle_length_s: number;
  speed_limit_kmh: number;
  distance_s1_s2_m: number;
  distance_s2_s3_m: number;
  min_green_s: number;
  max_green_s: number;
  yellow_change_s: number;
  all_red_s: number;
  min_pedestrian_clearance_s: number;
  default_controller: string;
  simulation_speed_factor: number;
  yolo_model_name: string;
  is_yolo_loaded: boolean;
  dataset_directory: string;
  is_dataset_installed: boolean;
}

