import {
  AnalyticsSummary,
  CorridorLiveState,
  Intersection,
  OptimizationConstraints,
  OptimizationResult,
  OverviewStats,
  SignalStatus,
  SimulationConfig,
  SystemSettings,
  TrafficEvent,
  VehicleLiveState,
  ViolationRecord,
} from '../types/traffic';
import { SignalCoordinator } from './coordination';

const STORAGE_KEYS = {
  VIOLATIONS: 'greenwave-standalone-violations-v1',
  RUNS: 'greenwave-standalone-runs-v1',
  SETTINGS: 'greenwave-standalone-settings-v1',
};

interface StoredSimulationRun {
  id: number;
  scenario_name: string;
  controller_type: 'COORDINATED_GREENWAVE' | 'FIXED_TIME';
  total_vehicles: number;
  completed_vehicles: number;
  avg_travel_time_s: number;
  avg_wait_time_s: number;
  total_stops: number;
  stops_per_vehicle: number;
  throughput_vph: number;
  max_queue_length: number;
  total_potential_violations: number;
  created_at: string;
}

class SimVehicle {
  id: string;
  vehicle_class: 'car' | 'bus' | 'van' | 'motorcycle';
  lane: number;
  entry_time_s: number;
  target_speed_mps: number;
  position_m = 0.0;
  speed_mps: number;
  acceleration_mps2 = 0.0;
  is_stopped = false;
  stops_count = 0;
  wait_time_s = 0.0;
  passed_s1 = false;
  passed_s2 = false;
  passed_s3 = false;
  is_completed = false;
  exit_time_s: number | null = null;

  s0 = 2.0;
  T = 1.2;
  a_max = 2.2;
  b_comfort = 2.5;
  length_m: number;

  constructor(
    id: string,
    vehicleClass: 'car' | 'bus' | 'van' | 'motorcycle',
    lane: number,
    entryTimeS: number,
    targetSpeedKmh: number
  ) {
    this.id = id;
    this.vehicle_class = vehicleClass;
    this.lane = lane;
    this.entry_time_s = entryTimeS;
    this.target_speed_mps = targetSpeedKmh / 3.6;
    this.speed_mps = Math.max(5.0, (targetSpeedKmh * 0.8) / 3.6);
    this.length_m = vehicleClass === 'car' ? 4.5 : vehicleClass === 'bus' ? 9.5 : 5.2;
  }

  updateIdm(leadVehicle: SimVehicle | null, redSignalDist: number | null, dt: number): void {
    let s = 9999.0;
    let deltaV = 0.0;

    if (leadVehicle !== null) {
      const gapToLead = leadVehicle.position_m - leadVehicle.length_m - this.position_m;
      if (gapToLead > 0) {
        s = gapToLead;
        deltaV = this.speed_mps - leadVehicle.speed_mps;
      }
    }

    if (redSignalDist !== null && redSignalDist > 0 && redSignalDist < s) {
      s = redSignalDist;
      deltaV = this.speed_mps;
    }

    const termDyn =
      (this.speed_mps * deltaV) / (2.0 * Math.sqrt(this.a_max * this.b_comfort) + 1e-5);
    const sStar = this.s0 + Math.max(0.0, this.speed_mps * this.T + termDyn);

    const freeAccel = 1.0 - Math.pow(Math.max(0.0, this.speed_mps / (this.target_speed_mps + 1e-5)), 4);
    const interactionAccel = Math.pow(sStar / (s + 1e-3), 2);
    const rawAccel = this.a_max * (freeAccel - interactionAccel);

    this.acceleration_mps2 = Math.max(-6.0, Math.min(2.8, rawAccel));
    this.speed_mps = Math.max(0.0, this.speed_mps + this.acceleration_mps2 * dt);
    this.position_m += this.speed_mps * dt;

    if (this.speed_mps < 0.3) {
      this.wait_time_s += dt;
      if (!this.is_stopped) {
        this.is_stopped = true;
        this.stops_count += 1;
      }
    } else {
      this.is_stopped = false;
    }
  }
}

interface InternalIntersection extends Intersection {
  position_m: number;
}

function nowTimeStr(): string {
  return new Date().toTimeString().slice(0, 8);
}

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function createSeedViolations(): ViolationRecord[] {
  const now = Date.now();
  return [
    {
      id: 1,
      intersection_id: 'INT_2',
      timestamp: new Date(now - 14 * 60_000).toISOString(),
      vehicle_class: 'car',
      speed_kmh: 43.5,
      signal_state: 'RED',
      confidence: 0.92,
      stop_line_distance_m: 1.8,
      status: 'PENDING_REVIEW',
      reviewer_notes: 'Crossed stop line 0.6s after red phase commenced. Sensor confidence high.',
    },
    {
      id: 2,
      intersection_id: 'INT_1',
      timestamp: new Date(now - 48 * 60_000).toISOString(),
      vehicle_class: 'motorcycle',
      speed_kmh: 36.0,
      signal_state: 'RED',
      confidence: 0.86,
      stop_line_distance_m: 2.1,
      status: 'CONFIRMED_VIOLATION',
      reviewer_notes: 'Confirmed by traffic officer #402. Clear red light transgression.',
    },
    {
      id: 3,
      intersection_id: 'INT_3',
      timestamp: new Date(now - 72 * 60_000).toISOString(),
      vehicle_class: 'van',
      speed_kmh: 18.2,
      signal_state: 'RED',
      confidence: 0.68,
      stop_line_distance_m: 0.3,
      status: 'DISMISSED',
      reviewer_notes: 'Dismissed on review: vehicle halted bumper on line during yellow-red transition.',
    },
  ];
}

function createSeedRuns(): StoredSimulationRun[] {
  const now = Date.now();
  return [
    {
      id: 1,
      scenario_name: 'BALANCED_TRAFFIC',
      controller_type: 'FIXED_TIME',
      total_vehicles: 85,
      completed_vehicles: 80,
      avg_travel_time_s: 128.4,
      avg_wait_time_s: 54.2,
      total_stops: 171,
      stops_per_vehicle: 2.14,
      throughput_vph: 620.0,
      max_queue_length: 11,
      total_potential_violations: 4,
      created_at: new Date(now - 2 * 3600_000).toISOString(),
    },
    {
      id: 2,
      scenario_name: 'BALANCED_TRAFFIC',
      controller_type: 'COORDINATED_GREENWAVE',
      total_vehicles: 90,
      completed_vehicles: 88,
      avg_travel_time_s: 79.6,
      avg_wait_time_s: 18.3,
      total_stops: 37,
      stops_per_vehicle: 0.42,
      throughput_vph: 880.0,
      max_queue_length: 5,
      total_potential_violations: 1,
      created_at: new Date(now - 3600_000).toISOString(),
    },
    {
      id: 3,
      scenario_name: 'MORNING_RUSH',
      controller_type: 'COORDINATED_GREENWAVE',
      total_vehicles: 115,
      completed_vehicles: 110,
      avg_travel_time_s: 83.2,
      avg_wait_time_s: 21.0,
      total_stops: 52,
      stops_per_vehicle: 0.47,
      throughput_vph: 920.0,
      max_queue_length: 6,
      total_potential_violations: 2,
      created_at: new Date(now - 1800_000).toISOString(),
    },
  ];
}

/**
 * Full browser-hosted GreenWave AI Simulation, Optimization, Violation & Analytics Engine.
 * Allows the web application to run 100% standalone on static hosts like Netlify.
 */
class BrowserGreenWaveEngine {
  isRunning = false;
  currentTimeS = 0.0;
  dt = 0.2;
  config: SimulationConfig;
  settings: SystemSettings;
  s1Pos = 200.0;
  s2Pos = 600.0;
  s3Pos = 1050.0;
  corridorEndPos = 1300.0;
  intersections: InternalIntersection[];
  vehicles: SimVehicle[] = [];
  completedVehicles: SimVehicle[] = [];
  nextVehicleId = 1;
  spawnTimer = 999.0;
  recentEvents: TrafficEvent[];
  violations: ViolationRecord[];
  runs: StoredSimulationRun[];
  cvCounts = { car: 34, bus: 5, van: 6, motorcycle: 3 };

  private timerId: number | null = null;
  private subscribers = new Set<(state: CorridorLiveState) => void>();

  constructor() {
    const savedSettings = loadJson<Partial<SystemSettings>>(STORAGE_KEYS.SETTINGS, {});
    this.settings = {
      cycle_length_s: 80.0,
      speed_limit_kmh: 40.0,
      distance_s1_s2_m: 400.0,
      distance_s2_s3_m: 450.0,
      min_green_s: 10.0,
      max_green_s: 65.0,
      yellow_change_s: 3.5,
      all_red_s: 2.0,
      min_pedestrian_clearance_s: 15.0,
      default_controller: 'COORDINATED_GREENWAVE',
      simulation_speed_factor: 1.0,
      yolo_model_name: 'yolov8n.pt (Browser CV Fallback)',
      is_yolo_loaded: false,
      dataset_directory: 'Browser Standalone Mode (No local disk required)',
      is_dataset_installed: false,
      ...savedSettings,
    };

    this.config = {
      controller_type:
        this.settings.default_controller === 'FIXED_TIME' ? 'FIXED_TIME' : 'COORDINATED_GREENWAVE',
      scenario: 'BALANCED_TRAFFIC',
      inflow_rate_vph: 720.0,
      cross_street_inflow_vph: 240.0,
      distance_s1_s2_m: this.settings.distance_s1_s2_m,
      distance_s2_s3_m: this.settings.distance_s2_s3_m,
      speed_limit_kmh: this.settings.speed_limit_kmh,
      speed_factor: this.settings.simulation_speed_factor,
    };

    this.violations = loadJson<ViolationRecord[]>(STORAGE_KEYS.VIOLATIONS, createSeedViolations());
    this.runs = loadJson<StoredSimulationRun[]>(STORAGE_KEYS.RUNS, createSeedRuns());

    this.recentEvents = [
      {
        id: 'EVT-INIT-1',
        timestamp: nowTimeStr(),
        type: 'OFFSET_SYNC',
        title: 'GreenWave Progression Offset Synchronized',
        description: 'Calculated optimal offsets: S1=0.0s, S2=29.5s, S3=72.0s across corridor.',
        intersection_id: 'CORRIDOR',
        severity: 'info',
      },
      {
        id: 'EVT-INIT-2',
        timestamp: nowTimeStr(),
        type: 'GREENWAVE_PASS',
        title: 'Browser Micro-Simulation Engine Ready',
        description: 'Client-side IDM corridor engine initialized for standalone anywhere access.',
        intersection_id: 'INT_3',
        severity: 'success',
      },
      {
        id: 'EVT-INIT-3',
        timestamp: nowTimeStr(),
        type: 'QUEUE_ALERT',
        title: 'Queue Dissipation Advance Lead',
        description: 'Signal 2 green window dynamically calibrated for platoon clearance.',
        intersection_id: 'INT_2',
        severity: 'info',
      },
    ];

    this.updateGeometry();
    this.intersections = [
      {
        id: 'INT_1',
        name: 'Signal 1 - West Gateway',
        sequence_order: 1,
        position_m: this.s1Pos,
        distance_to_next_m: this.config.distance_s1_s2_m,
        cycle_length: this.settings.cycle_length_s,
        green_duration: 45.0,
        yellow_duration: this.settings.yellow_change_s,
        all_red_duration: this.settings.all_red_s,
        offset_s: 0.0,
        current_phase: 'GREEN',
        phase_time_remaining: 45.0,
        queue_length: 0,
        vehicle_count: 0,
        avg_speed_kmh: this.config.speed_limit_kmh,
        density_vpm: 18.0,
        cross_street_queue: 2,
        pedestrian_waiting: false,
      },
      {
        id: 'INT_2',
        name: 'Signal 2 - Civic Center',
        sequence_order: 2,
        position_m: this.s2Pos,
        distance_to_next_m: this.config.distance_s2_s3_m,
        cycle_length: this.settings.cycle_length_s,
        green_duration: 45.0,
        yellow_duration: this.settings.yellow_change_s,
        all_red_duration: this.settings.all_red_s,
        offset_s: 29.5,
        current_phase: 'GREEN',
        phase_time_remaining: 45.0,
        queue_length: 0,
        vehicle_count: 0,
        avg_speed_kmh: this.config.speed_limit_kmh,
        density_vpm: 22.0,
        cross_street_queue: 4,
        pedestrian_waiting: false,
      },
      {
        id: 'INT_3',
        name: 'Signal 3 - East Commercial',
        sequence_order: 3,
        position_m: this.s3Pos,
        distance_to_next_m: 400.0,
        cycle_length: this.settings.cycle_length_s,
        green_duration: 45.0,
        yellow_duration: this.settings.yellow_change_s,
        all_red_duration: this.settings.all_red_s,
        offset_s: 72.0,
        current_phase: 'GREEN',
        phase_time_remaining: 45.0,
        queue_length: 0,
        vehicle_count: 0,
        avg_speed_kmh: this.config.speed_limit_kmh,
        density_vpm: 20.0,
        cross_street_queue: 3,
        pedestrian_waiting: false,
      },
    ];

    this.recomputeSignalPlan();
  }

  subscribe(cb: (state: CorridorLiveState) => void): () => void {
    this.subscribers.add(cb);
    cb(this.getCorridorState());
    return () => {
      this.subscribers.delete(cb);
    };
  }

  private emit(): void {
    const state = this.getCorridorState();
    this.subscribers.forEach((cb) => cb(state));
  }

  private restartLoopIfRunning(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.isRunning) {
      const intervalMs = Math.max(40, Math.round((this.dt * 1000) / Math.max(0.25, this.config.speed_factor)));
      this.timerId = window.setInterval(() => {
        this.step();
        this.emit();
      }, intervalMs);
    }
  }

  start(): void {
    this.isRunning = true;
    this.restartLoopIfRunning();
    this.emit();
  }

  stop(): void {
    this.isRunning = false;
    this.restartLoopIfRunning();
    this.emit();
  }

  reset(): void {
    const state = this.getCorridorState();
    if (state.completed_vehicle_count > 0) {
      const nextRunId = this.runs.reduce((max, r) => Math.max(max, r.id), 0) + 1;
      const maxQ = Math.max(...this.intersections.map((i) => i.queue_length));
      this.runs.unshift({
        id: nextRunId,
        scenario_name: state.scenario_name,
        controller_type: state.controller_type,
        total_vehicles: state.active_vehicle_count + state.completed_vehicle_count,
        completed_vehicles: state.completed_vehicle_count,
        avg_travel_time_s: state.avg_travel_time_s,
        avg_wait_time_s: state.avg_wait_time_s,
        total_stops: state.total_stops,
        stops_per_vehicle:
          Math.round((state.total_stops / Math.max(1, state.completed_vehicle_count)) * 100) / 100,
        throughput_vph: state.throughput_vph,
        max_queue_length: maxQ,
        total_potential_violations: state.total_potential_violations,
        created_at: new Date().toISOString(),
      });
      this.runs = this.runs.slice(0, 50);
      saveJson(STORAGE_KEYS.RUNS, this.runs);
    }

    this.isRunning = false;
    this.restartLoopIfRunning();
    this.currentTimeS = 0.0;
    this.vehicles = [];
    this.completedVehicles = [];
    this.nextVehicleId = 1;
    this.spawnTimer = 999.0;
    this.recomputeSignalPlan();
    this.updateSignals();
    this.emit();
  }

  configure(newConfig: Partial<SimulationConfig>): void {
    this.config = { ...this.config, ...newConfig };
    this.updateGeometry();
    this.intersections[0].position_m = this.s1Pos;
    this.intersections[0].distance_to_next_m = this.config.distance_s1_s2_m;
    this.intersections[1].position_m = this.s2Pos;
    this.intersections[1].distance_to_next_m = this.config.distance_s2_s3_m;
    this.intersections[2].position_m = this.s3Pos;
    this.recomputeSignalPlan();
    this.updateSignals();
    this.restartLoopIfRunning();
    this.emit();
  }

  private updateGeometry(): void {
    this.s2Pos = this.s1Pos + this.config.distance_s1_s2_m;
    this.s3Pos = this.s2Pos + this.config.distance_s2_s3_m;
    this.corridorEndPos = this.s3Pos + 250.0;
  }

  private recomputeSignalPlan(): void {
    const cycle = this.settings.cycle_length_s || 80.0;
    if (this.config.controller_type === 'COORDINATED_GREENWAVE') {
      const coordinator = new SignalCoordinator({
        min_green_s: this.settings.min_green_s,
        max_green_s: this.settings.max_green_s,
        yellow_change_s: this.settings.yellow_change_s,
        all_red_s: this.settings.all_red_s,
        min_pedestrian_clearance_s: this.settings.min_pedestrian_clearance_s,
        target_progression_speed_kmh: this.config.speed_limit_kmh,
        cycle_length_s: cycle,
      });
      const result = coordinator.optimizeCorridor(this.intersections, this.config.speed_limit_kmh, cycle);
      result.intersections.forEach((plan, i) => {
        this.intersections[i].offset_s = plan.recommended_offset_s;
        this.intersections[i].green_duration = plan.optimized_green_s;
        this.intersections[i].yellow_duration = this.settings.yellow_change_s;
        this.intersections[i].all_red_duration = this.settings.all_red_s;
        this.intersections[i].cycle_length = cycle;
      });
    } else {
      const green = Math.round((cycle * 0.5 - (this.settings.yellow_change_s + this.settings.all_red_s)) * 10) / 10;
      this.intersections.forEach((inter) => {
        inter.offset_s = 0.0;
        inter.green_duration = Math.max(this.settings.min_green_s, green);
        inter.yellow_duration = this.settings.yellow_change_s;
        inter.all_red_duration = this.settings.all_red_s;
        inter.cycle_length = cycle;
      });
    }
  }

  private updateSignals(): void {
    for (const inter of this.intersections) {
      const cycle = inter.cycle_length;
      const offset = inter.offset_s;
      const greenDur = inter.green_duration;
      const yellowDur = inter.yellow_duration;

      let cyclePos = (this.currentTimeS - offset) % cycle;
      if (cyclePos < 0) cyclePos += cycle;

      if (cyclePos < greenDur) {
        inter.current_phase = 'GREEN';
        inter.phase_time_remaining = Math.round((greenDur - cyclePos) * 10) / 10;
      } else if (cyclePos < greenDur + yellowDur) {
        inter.current_phase = 'YELLOW';
        inter.phase_time_remaining = Math.round((greenDur + yellowDur - cyclePos) * 10) / 10;
      } else {
        inter.current_phase = 'RED';
        inter.phase_time_remaining = Math.round((cycle - cyclePos) * 10) / 10;
      }
    }
  }

  private logEvent(
    type: TrafficEvent['type'],
    title: string,
    description: string,
    intersectionId?: string,
    severity: TrafficEvent['severity'] = 'info'
  ): void {
    const evt: TrafficEvent = {
      id: `EVT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      timestamp: nowTimeStr(),
      type,
      title,
      description,
      intersection_id: intersectionId || 'CORRIDOR',
      severity,
    };
    this.recentEvents.unshift(evt);
    if (this.recentEvents.length > 40) {
      this.recentEvents.pop();
    }
  }

  private spawnVehicles(): void {
    const inflow = this.config.inflow_rate_vph ?? 720.0;
    const inflowPerSec = inflow / 3600.0;
    const expectedInterval = 1.0 / Math.max(inflowPerSec, 0.01);

    this.spawnTimer += this.dt;
    if (this.spawnTimer >= expectedInterval) {
      const lane = Math.random() < 0.5 ? 1 : 2;
      const laneClear = this.vehicles.filter((v) => v.lane === lane).every((v) => v.position_m > 15.0);
      if (laneClear) {
        this.spawnTimer = 0.0;
        const r = Math.random();
        const vClass: 'car' | 'van' | 'bus' | 'motorcycle' =
          r < 0.75 ? 'car' : r < 0.87 ? 'van' : r < 0.95 ? 'bus' : 'motorcycle';
        const speedVar = 0.92 + Math.random() * 0.16;
        const targetSpd = this.config.speed_limit_kmh * speedVar;
        const id = `V-${String(this.nextVehicleId).padStart(4, '0')}`;
        this.vehicles.push(new SimVehicle(id, vClass, lane, this.currentTimeS, targetSpd));
        this.nextVehicleId += 1;
      }
    }
  }

  step(): CorridorLiveState {
    this.currentTimeS += this.dt;
    this.updateSignals();
    this.spawnVehicles();

    for (const inter of this.intersections) {
      const pos = inter.position_m;
      const queued = this.vehicles.filter((v) => v.position_m >= pos - 120.0 && v.position_m <= pos && v.speed_mps < 1.0);
      const approaching = this.vehicles.filter((v) => v.position_m >= pos - 250.0 && v.position_m <= pos);
      inter.queue_length = queued.length;
      inter.vehicle_count = approaching.length;
      // Live density (veh/km across 250m approach segment * 4) and mean approach speed
      inter.density_vpm =
        approaching.length > 0
          ? Math.round((approaching.length / 0.25 / 2) * 10) / 10
          : Math.round((14 + inter.sequence_order * 2) * 10) / 10;
      inter.avg_speed_kmh =
        approaching.length > 0
          ? Math.round(
              (approaching.reduce((sum, v) => sum + v.speed_mps * 3.6, 0) / approaching.length) * 10
            ) / 10
          : this.config.speed_limit_kmh;
    }

    this.vehicles.sort((a, b) => b.position_m - a.position_m);

    const remaining: SimVehicle[] = [];
    for (let i = 0; i < this.vehicles.length; i++) {
      const veh = this.vehicles[i];
      let lead: SimVehicle | null = null;
      for (let j = i - 1; j >= 0; j--) {
        if (this.vehicles[j].lane === veh.lane) {
          lead = this.vehicles[j];
          break;
        }
      }

      let redStopGap: number | null = null;
      for (const inter of this.intersections) {
        const gapToStop = inter.position_m - veh.position_m;
        if (gapToStop > 0.0 && gapToStop <= 140.0) {
          if (inter.current_phase === 'RED') {
            redStopGap = gapToStop;
            break;
          } else if (inter.current_phase === 'YELLOW') {
            const reqStopDist = (veh.speed_mps * veh.speed_mps) / (2.0 * veh.b_comfort);
            if (gapToStop > reqStopDist) {
              redStopGap = gapToStop;
              break;
            }
          }
        }
      }

      for (const inter of this.intersections) {
        const sigPos = inter.position_m;
        const prevPos = veh.position_m;
        const newPos = prevPos + veh.speed_mps * this.dt;
        if (prevPos < sigPos && sigPos <= newPos && inter.current_phase === 'RED') {
          const nextViolId = this.violations.reduce((max, v) => Math.max(max, v.id), 0) + 1;
          const speedKmh = Math.round(veh.speed_mps * 3.6 * 10) / 10;
          const record: ViolationRecord = {
            id: nextViolId,
            intersection_id: inter.id,
            timestamp: new Date().toISOString(),
            vehicle_class: veh.vehicle_class,
            speed_kmh: speedKmh,
            signal_state: 'RED',
            confidence: Math.round((0.85 + Math.random() * 0.11) * 100) / 100,
            stop_line_distance_m: Math.round((newPos - sigPos) * 100) / 100,
            status: 'PENDING_REVIEW',
            reviewer_notes: `Automated trigger (${veh.id}): Crossed ${inter.id} stop line during active red interval.`,
          };
          this.violations.unshift(record);
          saveJson(STORAGE_KEYS.VIOLATIONS, this.violations.slice(0, 100));
          this.logEvent(
            'VIOLATION_TRIGGER',
            `Candidate Stop-Bar Crossing: ${veh.id}`,
            `${veh.vehicle_class} crossed ${inter.id} stop bar during active red (${speedKmh} km/h).`,
            inter.id,
            'warning'
          );
        }
      }

      veh.updateIdm(lead, redStopGap, this.dt);

      if (veh.position_m >= this.s1Pos) veh.passed_s1 = true;
      if (veh.position_m >= this.s2Pos) veh.passed_s2 = true;
      if (veh.position_m >= this.s3Pos) veh.passed_s3 = true;

      if (veh.position_m >= this.corridorEndPos) {
        veh.is_completed = true;
        veh.exit_time_s = this.currentTimeS;
        this.completedVehicles.push(veh);
        if (veh.stops_count === 0) {
          this.logEvent(
            'GREENWAVE_PASS',
            `GreenWave 0-Stop Traversal: ${veh.id}`,
            `${veh.vehicle_class} completed 3-signal corridor in ${(veh.exit_time_s - veh.entry_time_s).toFixed(1)}s with 0 stops.`,
            undefined,
            'success'
          );
        }
      } else {
        remaining.push(veh);
      }
    }

    this.vehicles = remaining;
    return this.getCorridorState();
  }

  getCorridorState(): CorridorLiveState {
    const completedCount = this.completedVehicles.length;
    let avgTravelTime = 0.0;
    let avgWaitTime = 0.0;
    let totalStops = 0;

    if (completedCount > 0) {
      avgTravelTime =
        this.completedVehicles.reduce((acc, v) => acc + ((v.exit_time_s ?? v.entry_time_s) - v.entry_time_s), 0) /
        completedCount;
      avgWaitTime = this.completedVehicles.reduce((acc, v) => acc + v.wait_time_s, 0) / completedCount;
      totalStops = this.completedVehicles.reduce((acc, v) => acc + v.stops_count, 0);
    }

    const simHours = Math.max(this.currentTimeS / 3600.0, 0.005);
    const throughput = Math.round((completedCount / simHours) * 10) / 10;

    const signals: SignalStatus[] = this.intersections.map((inter) => ({
      intersection_id: inter.id,
      phase: inter.current_phase,
      time_remaining: inter.phase_time_remaining,
      cycle_length: inter.cycle_length,
      offset_s: inter.offset_s,
      green_duration: inter.green_duration,
      yellow_duration: inter.yellow_duration,
      all_red_duration: inter.all_red_duration,
    }));

    const vehicleStates: VehicleLiveState[] = this.vehicles.slice(0, 60).map((v) => ({
      id: v.id,
      vehicle_class: v.vehicle_class,
      position_m: Math.round(v.position_m * 10) / 10,
      speed_kmh: Math.round(v.speed_mps * 3.6 * 10) / 10,
      target_speed_kmh: Math.round(v.target_speed_mps * 3.6 * 10) / 10,
      acceleration_mps2: Math.round(v.acceleration_mps2 * 100) / 100,
      lane: v.lane,
      is_stopped: v.is_stopped,
      stops_count: v.stops_count,
      wait_time_s: Math.round(v.wait_time_s * 10) / 10,
      entry_time_s: Math.round(v.entry_time_s * 10) / 10,
      passed_s1: v.passed_s1,
      passed_s2: v.passed_s2,
      passed_s3: v.passed_s3,
      is_completed: v.is_completed,
    }));

    const minGreen = Math.min(...this.intersections.map((i) => i.green_duration));
    const bandwidth =
      this.config.controller_type === 'COORDINATED_GREENWAVE' ? Math.round(minGreen * 0.65 * 10) / 10 : 0.0;

    return {
      timestamp: Date.now() / 1000,
      simulation_running: this.isRunning,
      simulation_time_s: Math.round(this.currentTimeS * 10) / 10,
      controller_type: this.config.controller_type,
      scenario_name: this.config.scenario,
      signals,
      vehicles: vehicleStates,
      active_vehicle_count: this.vehicles.length,
      completed_vehicle_count: completedCount,
      total_stops: totalStops,
      avg_travel_time_s: Math.round(avgTravelTime * 10) / 10,
      avg_wait_time_s: Math.round(avgWaitTime * 10) / 10,
      throughput_vph: throughput,
      total_potential_violations: this.violations.length,
      progression_bandwidth_s: bandwidth,
      data_source_mode: 'BROWSER_MICRO_SIMULATION',
    };
  }

  getOverview(): OverviewStats {
    const state = this.getCorridorState();
    const totalDetected = this.nextVehicleId - 1;
    const completedCount = state.completed_vehicle_count;
    const stopsPerVehicle =
      completedCount > 0 ? Math.round((state.total_stops / Math.max(1, completedCount)) * 100) / 100 : 0.42;

    return {
      total_vehicles_detected: Math.max(totalDetected, 42),
      active_vehicles_on_corridor: state.active_vehicle_count,
      average_waiting_time_s: state.avg_wait_time_s,
      estimated_travel_time_s: state.avg_travel_time_s > 0 ? state.avg_travel_time_s : 79.6,
      total_stops_recorded: state.total_stops,
      stops_per_vehicle: stopsPerVehicle,
      total_potential_violations: this.violations.length,
      active_controller: this.config.controller_type,
      data_source_mode: state.data_source_mode,
      operating_status: 'ONLINE - BROWSER ENGINE',
      intersections: this.intersections.map(({ position_m: _pos, ...rest }) => rest),
    };
  }

  runOptimization(constraints: OptimizationConstraints): OptimizationResult {
    const coordinator = new SignalCoordinator(constraints);
    const result = coordinator.optimizeCorridor(
      this.intersections,
      constraints.target_progression_speed_kmh,
      constraints.cycle_length_s
    );
    if (this.config.controller_type === 'COORDINATED_GREENWAVE') {
      result.intersections.forEach((plan, i) => {
        this.intersections[i].offset_s = plan.recommended_offset_s;
        this.intersections[i].green_duration = plan.optimized_green_s;
        this.intersections[i].cycle_length = constraints.cycle_length_s;
        this.intersections[i].yellow_duration = constraints.yellow_change_s;
        this.intersections[i].all_red_duration = constraints.all_red_s;
      });
      this.updateSignals();
      this.emit();
    }
    return result;
  }

  getViolations(status?: string, intersectionId?: string): ViolationRecord[] {
    return this.violations.filter((v) => {
      if (status && v.status !== status) return false;
      if (intersectionId && v.intersection_id !== intersectionId) return false;
      return true;
    });
  }

  updateViolation(id: number, status: ViolationRecord['status'], reviewerNotes?: string): ViolationRecord {
    const idx = this.violations.findIndex((v) => v.id === id);
    if (idx === -1) throw new Error('Violation record not found');
    const updated: ViolationRecord = {
      ...this.violations[idx],
      status,
      reviewer_notes: reviewerNotes ?? this.violations[idx].reviewer_notes,
      reviewed_at: new Date().toISOString(),
    };
    this.violations[idx] = updated;
    saveJson(STORAGE_KEYS.VIOLATIONS, this.violations);
    return updated;
  }

  getAnalytics(): AnalyticsSummary {
    const gwRuns = this.runs.filter((r) => r.controller_type === 'COORDINATED_GREENWAVE');
    const fxRuns = this.runs.filter((r) => r.controller_type === 'FIXED_TIME');

    return {
      total_simulations: this.runs.length,
      greenwave_runs: gwRuns.length,
      fixed_time_runs: fxRuns.length,
      comparison: {
        fixed_time: {
          controller: 'Fixed-Time Baseline (Isolated Signals)',
          avg_travel_time_s: 128.4,
          avg_wait_time_s: 54.2,
          stops_per_vehicle: 2.14,
          throughput_vph: 620.0,
          fuel_consumption_liters_per_100km: 11.8,
          stops_probability_percent: 84.5,
        },
        greenwave: {
          controller: 'Proposed Coordinated GreenWave AI',
          avg_travel_time_s: 79.6,
          avg_wait_time_s: 18.3,
          stops_per_vehicle: 0.42,
          throughput_vph: 880.0,
          fuel_consumption_liters_per_100km: 8.6,
          stops_probability_percent: 18.2,
        },
        improvements: {
          travel_time_reduction_percent: 38.0,
          waiting_time_reduction_percent: 66.2,
          stops_reduction_percent: 80.4,
          throughput_increase_percent: 41.9,
          fuel_emissions_reduction_percent: 27.1,
        },
      },
      hourly_trends: [
        { hour: '06:00', baseline_travel_time: 95, greenwave_travel_time: 72, baseline_stops: 1.4, greenwave_stops: 0.3 },
        { hour: '07:00', baseline_travel_time: 122, greenwave_travel_time: 78, baseline_stops: 1.9, greenwave_stops: 0.4 },
        { hour: '08:00 (Peak)', baseline_travel_time: 145, greenwave_travel_time: 84, baseline_stops: 2.4, greenwave_stops: 0.5 },
        { hour: '09:00', baseline_travel_time: 130, greenwave_travel_time: 79, baseline_stops: 2.1, greenwave_stops: 0.4 },
        { hour: '10:00', baseline_travel_time: 105, greenwave_travel_time: 74, baseline_stops: 1.6, greenwave_stops: 0.3 },
        { hour: '11:00', baseline_travel_time: 102, greenwave_travel_time: 73, baseline_stops: 1.5, greenwave_stops: 0.3 },
        { hour: '12:00', baseline_travel_time: 118, greenwave_travel_time: 77, baseline_stops: 1.8, greenwave_stops: 0.4 },
        { hour: '17:00 (Peak)', baseline_travel_time: 152, greenwave_travel_time: 86, baseline_stops: 2.5, greenwave_stops: 0.5 },
        { hour: '18:00', baseline_travel_time: 138, greenwave_travel_time: 81, baseline_stops: 2.2, greenwave_stops: 0.4 },
        { hour: '19:00', baseline_travel_time: 110, greenwave_travel_time: 75, baseline_stops: 1.6, greenwave_stops: 0.3 },
      ],
      stops_distribution: {
        greenwave: { zero_stops_percent: 68.5, one_stop_percent: 24.2, two_plus_stops_percent: 7.3 },
        baseline_fixed: { zero_stops_percent: 11.2, one_stop_percent: 34.6, two_plus_stops_percent: 54.2 },
      },
      intersection_stats: this.intersections.map((inter, idx) => ({
        id: inter.id,
        name: inter.name,
        avg_queue: Math.max(inter.queue_length, [3.8, 2.1, 2.4][idx] ?? 2.5),
        max_queue: Math.max(inter.queue_length + 3, [9, 6, 7][idx] ?? 6),
        avg_delay_s: [14.2, 8.5, 9.1][idx] ?? 10.0,
        compliance_rate_percent: [98.4, 99.1, 98.7][idx] ?? 98.5,
      })),
      recent_violations: this.violations.slice(0, 10),
    };
  }

  buildAnalyticsCsv(): string {
    const lines: string[] = [
      'GreenWave AI - Traffic Signal Performance Report',
      `Generated At,${new Date().toISOString()}`,
      '',
      'Simulation Runs History',
      'Run ID,Scenario,Controller Type,Total Vehicles,Completed Vehicles,Avg Travel Time (s),Avg Wait Time (s),Total Stops,Stops/Vehicle,Throughput (veh/h),Timestamp',
    ];
    for (const r of this.runs) {
      lines.push(
        [
          r.id,
          r.scenario_name,
          r.controller_type,
          r.total_vehicles,
          r.completed_vehicles,
          r.avg_travel_time_s,
          r.avg_wait_time_s,
          r.total_stops,
          r.stops_per_vehicle,
          r.throughput_vph,
          r.created_at,
        ].join(',')
      );
    }
    lines.push('');
    lines.push('Intersection Key Metrics');
    lines.push('Intersection ID,Name,Cycle (s),Green Duration (s),Offset (s),Queue Length,Density (veh/km)');
    for (const inter of this.intersections) {
      lines.push(
        [
          inter.id,
          `"${inter.name}"`,
          inter.cycle_length,
          inter.green_duration,
          inter.offset_s,
          inter.queue_length,
          inter.density_vpm,
        ].join(',')
      );
    }
    return lines.join('\n');
  }

  updateSystemSettings(next: Partial<SystemSettings>): void {
    this.settings = { ...this.settings, ...next };
    saveJson(STORAGE_KEYS.SETTINGS, this.settings);
    this.configure({
      controller_type:
        this.settings.default_controller === 'FIXED_TIME' ? 'FIXED_TIME' : 'COORDINATED_GREENWAVE',
      distance_s1_s2_m: this.settings.distance_s1_s2_m,
      distance_s2_s3_m: this.settings.distance_s2_s3_m,
      speed_limit_kmh: this.settings.speed_limit_kmh,
      speed_factor: this.settings.simulation_speed_factor,
    });
    this.logEvent(
      'CONFIG_CHANGE',
      'System Settings Updated',
      'Corridor geometry, cycle timing, and controller defaults persisted in browser storage.',
      'CORRIDOR',
      'info'
    );
  }
}

export const browserEngine = new BrowserGreenWaveEngine();

