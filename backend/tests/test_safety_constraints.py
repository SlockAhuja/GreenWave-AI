import pytest
from app.core.safety_constraints import SafetyConstraintEngine

def test_ite_yellow_interval():
    engine = SafetyConstraintEngine(min_yellow_s=3.0)
    # At 40 km/h: Y = 1.0 + (11.11 / (2 * 3.05)) = 1.0 + 1.82 = 2.82s -> clamped to min 3.0s
    y1 = engine.calculate_ite_yellow(40.0)
    assert y1 >= 3.0

    # At 60 km/h: Y = 1.0 + (16.67 / 6.10) = 3.7s
    y2 = engine.calculate_ite_yellow(60.0)
    assert y2 >= 3.7

def test_ite_all_red_clearance():
    engine = SafetyConstraintEngine(min_all_red_s=2.0)
    r = engine.calculate_ite_all_red(intersection_width_m=18.0, approach_speed_kmh=40.0)
    assert r >= 2.0

def test_safety_clamping_minimum_green():
    engine = SafetyConstraintEngine(min_green_s=10.0, max_green_s=60.0)
    res = engine.verify_and_clamp_timings(
        proposed_green_s=4.0,  # Below 10.0s
        cycle_length_s=80.0
    )
    assert res.adjusted_green_s == 10.0
    assert not res.is_safe  # Flagged constraint violation
    assert len(res.violations) > 0

def test_safety_clamping_pedestrian_call():
    engine = SafetyConstraintEngine(min_green_s=10.0, min_pedestrian_clearance_s=15.0)
    res = engine.verify_and_clamp_timings(
        proposed_green_s=12.0,
        cycle_length_s=80.0,
        pedestrian_call=True
    )
    assert res.adjusted_green_s >= 15.0
