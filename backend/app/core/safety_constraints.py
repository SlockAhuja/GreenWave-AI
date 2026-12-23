"""
Safety Constraints Enforcement for Traffic Signal Operations.
Compliant with FHWA (Federal Highway Administration) & ITE (Institute of Transportation Engineers) standards.
"""

from dataclasses import dataclass
from typing import Tuple, List

@dataclass
class SafetyVerificationResult:
    is_safe: bool
    adjusted_green_s: float
    yellow_interval_s: float
    all_red_interval_s: float
    pedestrian_safe: bool
    violations: List[str]

class SafetyConstraintEngine:
    def __init__(
        self,
        min_green_s: float = 10.0,
        max_green_s: float = 65.0,
        min_yellow_s: float = 3.0,
        min_all_red_s: float = 2.0,
        min_pedestrian_clearance_s: float = 15.0,
        min_cross_street_green_s: float = 12.0
    ):
        self.min_green_s = min_green_s
        self.max_green_s = max_green_s
        self.min_yellow_s = min_yellow_s
        self.min_all_red_s = min_all_red_s
        self.min_pedestrian_clearance_s = min_pedestrian_clearance_s
        self.min_cross_street_green_s = min_cross_street_green_s

    def calculate_ite_yellow(self, approach_speed_kmh: float, grade_percent: float = 0.0) -> float:
        """
        ITE kinematic formula for yellow change interval:
        Y = t_r + v / (2 * a + 2 * g * G)
        where:
        t_r = perception-reaction time (1.0 s)
        v = approach speed (m/s)
        a = deceleration rate (3.05 m/s^2 standard)
        g = 9.81 m/s^2
        """
        t_r = 1.0
        a = 3.05
        v = approach_speed_kmh / 3.6
        y = t_r + v / (2.0 * a + 2.0 * 9.81 * (grade_percent / 100.0))
        return max(self.min_yellow_s, round(y, 1))

    def calculate_ite_all_red(self, intersection_width_m: float = 18.0, approach_speed_kmh: float = 40.0) -> float:
        """
        ITE all-red clearance interval formula:
        R = (w + L) / v
        where:
        w = intersection width (m)
        L = standard vehicle length (6.0 m)
        v = clearance speed (m/s)
        """
        L = 6.0
        v = max(approach_speed_kmh / 3.6, 5.0)
        r = (intersection_width_m + L) / v
        return max(self.min_all_red_s, round(r, 1))

    def verify_and_clamp_timings(
        self,
        proposed_green_s: float,
        cycle_length_s: float,
        approach_speed_kmh: float = 40.0,
        pedestrian_call: bool = False,
        cross_street_queue: int = 0
    ) -> SafetyVerificationResult:
        violations = []
        is_safe = True

        yellow = self.calculate_ite_yellow(approach_speed_kmh)
        all_red = self.calculate_ite_all_red(approach_speed_kmh=approach_speed_kmh)

        # Cross street clearance budget
        # Cycle = G_main + Y_main + AR_main + G_cross + Y_cross + AR_cross
        min_cross_total = self.min_cross_street_green_s + yellow + all_red
        max_allowable_green = cycle_length_s - (yellow + all_red + min_cross_total)
        max_allowable_green = min(max_allowable_green, self.max_green_s)

        green = proposed_green_s

        if green < self.min_green_s:
            violations.append(f"Proposed green {green:.1f}s is below minimum {self.min_green_s:.1f}s.")
            green = self.min_green_s
            is_safe = False

        if green > max_allowable_green:
            violations.append(
                f"Proposed green {green:.1f}s exceeds safe clearance limit {max_allowable_green:.1f}s "
                f"(starves cross-street queue={cross_street_queue})."
            )
            green = max_allowable_green
            is_safe = False

        ped_safe = True
        if pedestrian_call and green < self.min_pedestrian_clearance_s:
            violations.append(
                f"Green interval {green:.1f}s insufficient for active pedestrian call "
                f"(requires {self.min_pedestrian_clearance_s:.1f}s)."
            )
            green = max(green, self.min_pedestrian_clearance_s)
            ped_safe = False

        return SafetyVerificationResult(
            is_safe=is_safe and ped_safe,
            adjusted_green_s=round(green, 1),
            yellow_interval_s=yellow,
            all_red_interval_s=all_red,
            pedestrian_safe=ped_safe,
            violations=violations
        )
