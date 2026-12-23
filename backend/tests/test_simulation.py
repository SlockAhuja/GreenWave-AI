import pytest
from app.core.simulation_engine import Vehicle, CorridorSimulationEngine
from app.models.schemas import SimulationConfig

def test_idm_vehicle_deceleration_approaching_obstacle():
    # Fast vehicle approaching obstacle
    v = Vehicle(vehicle_id="V-TEST-1", target_speed_kmh=40.0)
    v.speed_mps = 11.11  # 40 km/h
    v.position_m = 100.0

    # Obstacle (stationary lead or red light) at position 130m (gap = 30m)
    v.update_idm(lead_vehicle=None, red_signal_dist=30.0, dt=0.2)
    # Acceleration should be negative (braking)
    assert v.acceleration_mps2 < 0.0

def test_simulation_engine_step_and_progression():
    sim = CorridorSimulationEngine()
    sim.reset()
    assert len(sim.vehicles) == 0

    # Advance 10 steps (2 seconds)
    for _ in range(15):
        sim.step()

    # Vehicles should have spawned
    assert len(sim.vehicles) > 0
    state = sim.get_corridor_state()
    assert state.simulation_time_s > 0.0
    assert len(state.signals) == 3

def test_controller_mode_switch():
    sim = CorridorSimulationEngine()
    sim.configure(SimulationConfig(controller_type="FIXED_TIME"))
    assert sim.config.controller_type == "FIXED_TIME"
    assert sim.intersections[1]["offset_s"] == 0.0

    sim.configure(SimulationConfig(controller_type="COORDINATED_GREENWAVE"))
    assert sim.config.controller_type == "COORDINATED_GREENWAVE"
    # Offset should now be non-zero for coordinated green wave
    assert sim.intersections[1]["offset_s"] > 0.0
