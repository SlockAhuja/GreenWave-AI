import pytest
from app.core.coordination import SignalCoordinator
from app.models.schemas import OptimizationConstraints

def test_travel_time_calculation():
    # Prompt specification: 400m at 30 km/h has estimated travel time of 48 seconds
    t1 = SignalCoordinator.calculate_travel_time(distance_m=400.0, speed_kmh=30.0)
    assert t1 == 48.0

    # 400m at 40 km/h: 400 / (40 / 3.6) = 36.0 seconds
    t2 = SignalCoordinator.calculate_travel_time(distance_m=400.0, speed_kmh=40.0)
    assert t2 == 36.0

def test_queue_clearance_allowance():
    # Zero queue -> zero clearance
    assert SignalCoordinator.calculate_queue_clearance_time(0) == 0.0

    # 4 vehicles, 2 lanes -> 2 vehicles deep. Startup lost 2.5s + 2 * 2.0s = 6.5s
    t_clear = SignalCoordinator.calculate_queue_clearance_time(4, lanes=2)
    assert t_clear == 6.5

def test_corridor_optimization():
    coordinator = SignalCoordinator(OptimizationConstraints(
        target_progression_speed_kmh=40.0,
        cycle_length_s=80.0
    ))

    intersections = [
        {"id": "INT_1", "name": "Signal 1", "distance_to_next_m": 400.0, "queue_length": 0, "vehicle_count": 20},
        {"id": "INT_2", "name": "Signal 2", "distance_to_next_m": 450.0, "queue_length": 4, "vehicle_count": 22},
        {"id": "INT_3", "name": "Signal 3", "distance_to_next_m": 400.0, "queue_length": 2, "vehicle_count": 18},
    ]

    result = coordinator.optimize_corridor(intersections, progression_speed_kmh=40.0, cycle_length_s=80.0)

    assert len(result.intersections) == 3
    # Master intersection (Signal 1) offset is always 0.0
    assert result.intersections[0].recommended_offset_s == 0.0

    # Signal 2 offset should account for travel time (36s) minus queue dissipation (6.5s) = 29.5s
    assert result.intersections[1].recommended_offset_s == 29.5

    # Bandwidth efficiency should be positive
    assert result.progression_bandwidth_s > 10.0
    assert result.bandwidth_efficiency_percent > 20.0
