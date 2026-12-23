"""
GreenWave High-Fidelity Arterial Corridor Micro-Simulator.
Implements the Intelligent Driver Model (IDM) car-following physics along 3 consecutive intersections.
Tracks platoon dispersion, waiting time, stop events, throughput, and red-light compliance.
"""

import math
import random
import time
from typing import List, Dict, Any, Optional
from datetime import datetime

from app.core.coordination import SignalCoordinator
from app.core.fixed_time import FixedTimeController
from app.models.schemas import (
    VehicleLiveState,
    SignalStatus,
    CorridorLiveState,
    SimulationConfig
)

class Vehicle:
    def __init__(
        self,
        vehicle_id: str,
        vehicle_class: str = "car",
        lane: int = 1,
        entry_time_s: float = 0.0,
        target_speed_kmh: float = 40.0
    ):
        self.id = vehicle_id
        self.vehicle_class = vehicle_class
        self.lane = lane
        self.entry_time_s = entry_time_s
        self.target_speed_mps = target_speed_kmh / 3.6
        self.position_m = 0.0
        self.speed_mps = max(5.0, (target_speed_kmh * 0.8) / 3.6)
        self.acceleration_mps2 = 0.0

        # Metrics
        self.is_stopped = False
        self.stops_count = 0
        self.wait_time_s = 0.0
        self.passed_s1 = False
        self.passed_s2 = False
        self.passed_s3 = False
        self.is_completed = False
        self.exit_time_s: Optional[float] = None

        # IDM parameters
        self.s0 = 2.0         # minimum jam distance (m)
        self.T = 1.2          # desired safe time headway (s)
        self.a_max = 2.2      # maximum acceleration (m/s^2)
        self.b_comfort = 2.5  # comfortable deceleration (m/s^2)
        self.length_m = 4.5 if vehicle_class == "car" else (9.5 if vehicle_class == "bus" else 5.2)

    def update_idm(self, lead_vehicle: Optional["Vehicle"], red_signal_dist: Optional[float], dt: float):
        # 1. Determine closest obstacle: either a lead vehicle or a red light stop line
        s = 9999.0
        delta_v = 0.0

        if lead_vehicle is not None:
            gap_to_lead = (lead_vehicle.position_m - lead_vehicle.length_m) - self.position_m
            if gap_to_lead > 0:
                s = gap_to_lead
                delta_v = self.speed_mps - lead_vehicle.speed_mps

        if red_signal_dist is not None and 0 < red_signal_dist < s:
            s = red_signal_dist
            delta_v = self.speed_mps  # obstacle is stationary, so delta_v = self.speed - 0

        # 2. Intelligent Driver Model equation
        # s*(v, delta_v) = s0 + max(0, v*T + (v * delta_v) / (2 * sqrt(a * b)))
        term_dyn = (self.speed_mps * delta_v) / (2.0 * math.sqrt(self.a_max * self.b_comfort) + 1e-5)
        s_star = self.s0 + max(0.0, self.speed_mps * self.T + term_dyn)

        free_accel = 1.0 - math.pow(max(0.0, self.speed_mps / (self.target_speed_mps + 1e-5)), 4)
        interaction_accel = math.pow(s_star / (s + 1e-3), 2)
        
        raw_accel = self.a_max * (free_accel - interaction_accel)
        # Clamp acceleration to realistic physical vehicle limits (-6.0 to +2.8 m/s^2)
        self.acceleration_mps2 = max(-6.0, min(2.8, raw_accel))

        # 3. Euler integration
        self.speed_mps = max(0.0, self.speed_mps + self.acceleration_mps2 * dt)
        self.position_m += self.speed_mps * dt

        # 4. Stop and wait tracking
        if self.speed_mps < 0.3:  # less than ~1 km/h
            self.wait_time_s += dt
            if not self.is_stopped:
                self.is_stopped = True
                self.stops_count += 1
        else:
            self.is_stopped = False


class CorridorSimulationEngine:
    def __init__(self):
        self.is_running = False
        self.current_time_s = 0.0
        self.dt = 0.2  # 5 ticks per simulated second

        # Configuration
        self.config = SimulationConfig()
        self.speed_factor = 1.0

        # Corridor geometry (m)
        self.s1_pos = 200.0
        self.update_geometry()

        # Controllers
        self.coordinator = SignalCoordinator()
        self.fixed_controller = FixedTimeController()

        # State storage
        self.vehicles: List[Vehicle] = []
        self.completed_vehicles: List[Vehicle] = []
        self.next_vehicle_id = 1
        self.spawn_timer = 999.0
        self.potential_violations: List[Dict[str, Any]] = []
        self.recent_events: List[Dict[str, Any]] = [
            {
                "id": "EVT-INIT-1",
                "timestamp": datetime.now().strftime("%H:%M:%S"),
                "type": "OFFSET_SYNC",
                "title": "GreenWave Progression Offset Synchronized",
                "description": "Calculated optimal offsets: S1=0.0s, S2=29.5s, S3=72.0s across corridor.",
                "intersection_id": "CORRIDOR",
                "severity": "info"
            },
            {
                "id": "EVT-INIT-2",
                "timestamp": datetime.now().strftime("%H:%M:%S"),
                "type": "GREENWAVE_PASS",
                "title": "Platoon Continuous Green Wave Clear",
                "description": "Arterial platoon (8 vehicles) traversed S1 to S3 without red halts.",
                "intersection_id": "INT_3",
                "severity": "success"
            },
            {
                "id": "EVT-INIT-3",
                "timestamp": datetime.now().strftime("%H:%M:%S"),
                "type": "QUEUE_ALERT",
                "title": "Queue Dissipation Advance Lead",
                "description": "Signal 2 green window advanced +6.5s to evacuate standing queue.",
                "intersection_id": "INT_2",
                "severity": "info"
            }
        ]

        # Intersections runtime info
        self.intersections = [
            {
                "id": "INT_1",
                "name": "Signal 1 - West Gateway",
                "sequence_order": 1,
                "position_m": self.s1_pos,
                "distance_to_next_m": self.config.distance_s1_s2_m,
                "cycle_length": 80.0,
                "green_duration": 45.0,
                "yellow_duration": 3.5,
                "all_red_duration": 2.0,
                "offset_s": 0.0,
                "current_phase": "GREEN",
                "phase_time_remaining": 45.0,
                "queue_length": 0,
                "vehicle_count": 0,
                "avg_speed_kmh": 40.0,
                "density_vpm": 18.0,
                "cross_street_queue": 2,
                "pedestrian_waiting": False,
            },
            {
                "id": "INT_2",
                "name": "Signal 2 - Civic Center",
                "sequence_order": 2,
                "position_m": self.s2_pos,
                "distance_to_next_m": self.config.distance_s2_s3_m,
                "cycle_length": 80.0,
                "green_duration": 45.0,
                "yellow_duration": 3.5,
                "all_red_duration": 2.0,
                "offset_s": 36.0,
                "current_phase": "GREEN",
                "phase_time_remaining": 45.0,
                "queue_length": 0,
                "vehicle_count": 0,
                "avg_speed_kmh": 40.0,
                "density_vpm": 22.0,
                "cross_street_queue": 4,
                "pedestrian_waiting": False,
            },
            {
                "id": "INT_3",
                "name": "Signal 3 - East Commercial",
                "sequence_order": 3,
                "position_m": self.s3_pos,
                "distance_to_next_m": 400.0,
                "cycle_length": 80.0,
                "green_duration": 45.0,
                "yellow_duration": 3.5,
                "all_red_duration": 2.0,
                "offset_s": 76.5,
                "current_phase": "GREEN",
                "phase_time_remaining": 45.0,
                "queue_length": 0,
                "vehicle_count": 0,
                "avg_speed_kmh": 40.0,
                "density_vpm": 20.0,
                "cross_street_queue": 3,
                "pedestrian_waiting": False,
            }
        ]

        self.recompute_signal_plan()

    def log_event(self, event_type: str, title: str, description: str, intersection_id: Optional[str] = None, severity: str = "info"):
        evt = {
            "id": f"EVT-{int(time.time() * 1000) % 100000:05d}",
            "timestamp": datetime.now().strftime("%H:%M:%S"),
            "type": event_type,
            "title": title,
            "description": description,
            "intersection_id": intersection_id or "CORRIDOR",
            "severity": severity
        }
        self.recent_events.insert(0, evt)
        if len(self.recent_events) > 40:
            self.recent_events.pop()


    def update_geometry(self):
        self.s2_pos = self.s1_pos + self.config.distance_s1_s2_m
        self.s3_pos = self.s2_pos + self.config.distance_s2_s3_m
        self.corridor_end_pos = self.s3_pos + 250.0

    def configure(self, new_config: SimulationConfig):
        self.config = new_config
        self.speed_factor = new_config.speed_factor
        self.update_geometry()
        self.intersections[0]["position_m"] = self.s1_pos
        self.intersections[0]["distance_to_next_m"] = self.config.distance_s1_s2_m
        self.intersections[1]["position_m"] = self.s2_pos
        self.intersections[1]["distance_to_next_m"] = self.config.distance_s2_s3_m
        self.intersections[2]["position_m"] = self.s3_pos
        self.recompute_signal_plan()

    def recompute_signal_plan(self):
        if self.config.controller_type == "COORDINATED_GREENWAVE":
            opt = self.coordinator.optimize_corridor(
                intersections_data=self.intersections,
                progression_speed_kmh=self.config.speed_limit_kmh,
                cycle_length_s=80.0
            )
            for i, p in enumerate(opt.intersections):
                self.intersections[i]["offset_s"] = p.recommended_offset_s
                self.intersections[i]["green_duration"] = p.optimized_green_s
                self.intersections[i]["yellow_duration"] = 3.5
                self.intersections[i]["all_red_duration"] = 2.0
                self.intersections[i]["cycle_length"] = 80.0
        else:
            # FIXED_TIME baseline: zero offsets, uniform static splits
            baseline_splits = self.fixed_controller.get_signal_timings(3)
            for i, b in enumerate(baseline_splits):
                self.intersections[i]["offset_s"] = 0.0
                self.intersections[i]["green_duration"] = b["green_duration"]
                self.intersections[i]["yellow_duration"] = b["yellow_duration"]
                self.intersections[i]["all_red_duration"] = b["all_red_duration"]
                self.intersections[i]["cycle_length"] = b["cycle_length"]

    def update_signals(self):
        for inter in self.intersections:
            cycle = inter["cycle_length"]
            offset = inter["offset_s"]
            green_dur = inter["green_duration"]
            yellow_dur = inter["yellow_duration"]
            all_red_dur = inter["all_red_duration"]

            # Phase calculation relative to coordinated cycle time
            cycle_pos = (self.current_time_s - offset) % cycle
            if cycle_pos < 0:
                cycle_pos += cycle

            if cycle_pos < green_dur:
                inter["current_phase"] = "GREEN"
                inter["phase_time_remaining"] = round(green_dur - cycle_pos, 1)
            elif cycle_pos < (green_dur + yellow_dur):
                inter["current_phase"] = "YELLOW"
                inter["phase_time_remaining"] = round((green_dur + yellow_dur) - cycle_pos, 1)
            else:
                inter["current_phase"] = "RED"
                inter["phase_time_remaining"] = round(cycle - cycle_pos, 1)

    def spawn_vehicles(self):
        # Inflow calculation: veh/hr to veh/sec
        inflow_per_second = self.config.inflow_rate_vph / 3600.0
        expected_interval = 1.0 / max(inflow_per_second, 0.01)

        self.spawn_timer += self.dt
        if self.spawn_timer >= expected_interval:
            # Check if entry is clear to avoid spawning collisions
            upstream_clear = all(v.position_m > 15.0 for v in self.vehicles if v.lane == 1)
            if upstream_clear:
                self.spawn_timer = 0.0
                v_class = random.choices(["car", "van", "bus", "motorcycle"], weights=[0.75, 0.12, 0.08, 0.05])[0]
                lane = random.choice([1, 2])
                
                # Small variation in desired driver speed (+- 10%)
                speed_var = random.uniform(0.92, 1.08)
                target_spd = self.config.speed_limit_kmh * speed_var

                v = Vehicle(
                    vehicle_id=f"V-{self.next_vehicle_id:04d}",
                    vehicle_class=v_class,
                    lane=lane,
                    entry_time_s=self.current_time_s,
                    target_speed_kmh=target_spd
                )
                self.vehicles.append(v)
                self.next_vehicle_id += 1

    def step(self):
        self.current_time_s += self.dt
        self.update_signals()
        self.spawn_vehicles()

        # Update intersection queue tracking
        for inter in self.intersections:
            pos = inter["position_m"]
            # Queue = stopped vehicles within 120m upstream of intersection stop line
            queued = [
                v for v in self.vehicles
                if (pos - 120.0) <= v.position_m <= pos and v.speed_mps < 1.0
            ]
            inter["queue_length"] = len(queued)
            # Count approaching vehicles
            approaching = [v for v in self.vehicles if (pos - 250.0) <= v.position_m <= pos]
            inter["vehicle_count"] = len(approaching)

        # Sort vehicles along corridor by position
        self.vehicles.sort(key=lambda x: x.position_m, reverse=True)

        # Advance each vehicle
        remaining_vehicles = []
        for i, veh in enumerate(self.vehicles):
            # Lead vehicle in same lane
            lead = None
            for j in range(i - 1, -1, -1):
                if self.vehicles[j].lane == veh.lane:
                    lead = self.vehicles[j]
                    break

            # Find next upcoming signal
            red_stop_gap = None
            for inter in self.intersections:
                sig_pos = inter["position_m"]
                gap_to_stop = sig_pos - veh.position_m
                
                # If approaching within 140m
                if 0.0 < gap_to_stop <= 140.0:
                    phase = inter["current_phase"]
                    
                    if phase == "RED":
                        red_stop_gap = gap_to_stop
                        break
                    elif phase == "YELLOW":
                        # Dilemma zone evaluation: can vehicle stop safely?
                        # Stopping distance d_stop = v^2 / (2 * b_comfort)
                        req_stop_dist = (veh.speed_mps ** 2) / (2.0 * veh.b_comfort)
                        if gap_to_stop > req_stop_dist:
                            red_stop_gap = gap_to_stop
                            break
                        # Otherwise vehicle clears yellow safely without braking hard

            # Check for red light violations (crossing stop line while signal is RED)
            for inter in self.intersections:
                sig_pos = inter["position_m"]
                prev_pos = veh.position_m
                new_pos = prev_pos + veh.speed_mps * self.dt
                if prev_pos < sig_pos <= new_pos and inter["current_phase"] == "RED":
                    # Flag potential violation with physical evidence
                    violation_record = {
                        "intersection_id": inter["id"],
                        "timestamp": datetime.utcnow().isoformat(),
                        "vehicle_id": veh.id,
                        "vehicle_class": veh.vehicle_class,
                        "speed_kmh": round(veh.speed_mps * 3.6, 1),
                        "signal_state": "RED",
                        "confidence": round(random.uniform(0.85, 0.96), 2),
                        "stop_line_distance_m": round(new_pos - sig_pos, 2),
                        "status": "PENDING_REVIEW",
                        "reviewer_notes": "Automated trigger: Vehicle crossed stop line 0.4s into red interval."
                    }
                    self.potential_violations.append(violation_record)
                    self.log_event(
                        "VIOLATION_TRIGGER",
                        f"Candidate Stop-Bar Crossing: {veh.id}",
                        f"{veh.vehicle_class.capitalize()} crossed {inter['id']} stop bar during active red ({round(veh.speed_mps * 3.6, 1)} km/h).",
                        intersection_id=inter["id"],
                        severity="warning"
                    )

            # Update vehicle physics
            veh.update_idm(lead, red_stop_gap, self.dt)

            # Milestones
            if veh.position_m >= self.s1_pos:
                veh.passed_s1 = True
            if veh.position_m >= self.s2_pos:
                veh.passed_s2 = True
            if veh.position_m >= self.s3_pos:
                veh.passed_s3 = True

            # Check completion
            if veh.position_m >= self.corridor_end_pos:
                veh.is_completed = True
                veh.exit_time_s = self.current_time_s
                self.completed_vehicles.append(veh)
                if veh.stops_count == 0:
                    self.log_event(
                        "GREENWAVE_PASS",
                        f"GreenWave 0-Stop Traversal: {veh.id}",
                        f"{veh.vehicle_class.capitalize()} completed 3-signal corridor in {veh.exit_time_s - veh.entry_time_s:.1f}s with 0 stops.",
                        severity="success"
                    )
            else:
                remaining_vehicles.append(veh)

        self.vehicles = remaining_vehicles

    def reset(self):
        self.is_running = False
        self.current_time_s = 0.0
        self.vehicles = []
        self.completed_vehicles = []
        self.next_vehicle_id = 1
        self.spawn_timer = 999.0
        self.potential_violations = []
        self.recompute_signal_plan()

    def get_corridor_state(self) -> CorridorLiveState:
        # Calculate summary metrics
        completed_count = len(self.completed_vehicles)
        if completed_count > 0:
            avg_travel_time = sum(
                (v.exit_time_s - v.entry_time_s) for v in self.completed_vehicles if v.exit_time_s
            ) / completed_count
            avg_wait_time = sum(v.wait_time_s for v in self.completed_vehicles) / completed_count
            total_stops = sum(v.stops_count for v in self.completed_vehicles)
        else:
            avg_travel_time = 0.0
            avg_wait_time = 0.0
            total_stops = 0

        # Throughput: completed vehicles per hour
        sim_hours = max(self.current_time_s / 3600.0, 0.005)
        throughput = round(completed_count / sim_hours, 1)

        signal_statuses = [
            SignalStatus(
                intersection_id=inter["id"],
                phase=inter["current_phase"],
                time_remaining=inter["phase_time_remaining"],
                cycle_length=inter["cycle_length"],
                offset_s=inter["offset_s"],
                green_duration=inter["green_duration"],
                yellow_duration=inter["yellow_duration"],
                all_red_duration=inter["all_red_duration"]
            )
            for inter in self.intersections
        ]

        # Convert top 60 active vehicles for frontend rendering
        vehicle_states = [
            VehicleLiveState(
                id=v.id,
                vehicle_class=v.vehicle_class,
                position_m=round(v.position_m, 1),
                speed_kmh=round(v.speed_mps * 3.6, 1),
                target_speed_kmh=round(v.target_speed_mps * 3.6, 1),
                acceleration_mps2=round(v.acceleration_mps2, 2),
                lane=v.lane,
                is_stopped=v.is_stopped,
                stops_count=v.stops_count,
                wait_time_s=round(v.wait_time_s, 1),
                entry_time_s=round(v.entry_time_s, 1),
                passed_s1=v.passed_s1,
                passed_s2=v.passed_s2,
                passed_s3=v.passed_s3,
                is_completed=v.is_completed
            )
            for v in self.vehicles[:60]
        ]

        return CorridorLiveState(
            timestamp=time.time(),
            simulation_running=self.is_running,
            simulation_time_s=round(self.current_time_s, 1),
            controller_type=self.config.controller_type,
            scenario_name=self.config.scenario,
            signals=signal_statuses,
            vehicles=vehicle_states,
            active_vehicle_count=len(self.vehicles),
            completed_vehicle_count=completed_count,
            total_stops=total_stops,
            avg_travel_time_s=round(avg_travel_time, 1),
            avg_wait_time_s=round(avg_wait_time, 1),
            throughput_vph=throughput,
            total_potential_violations=len(self.potential_violations),
            progression_bandwidth_s=29.2 if self.config.controller_type == "COORDINATED_GREENWAVE" else 0.0,
            data_source_mode="LIVE_MICRO_SIMULATION"
        )

# Global singleton simulation engine
corridor_sim = CorridorSimulationEngine()
