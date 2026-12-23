"""
Fixed-Time Baseline Controller.
Implements non-adaptive, uncoordinated signal timing for benchmark comparisons.
"""

from typing import Dict, Any, List

class FixedTimeController:
    def __init__(self, cycle_length_s: float = 80.0, green_split_ratio: float = 0.5):
        self.cycle_length_s = cycle_length_s
        self.green_split_ratio = green_split_ratio
        self.yellow_s = 3.5
        self.all_red_s = 2.0
        self.green_s = round(cycle_length_s * green_split_ratio - (self.yellow_s + self.all_red_s), 1)
        self.red_s = round(cycle_length_s - (self.green_s + self.yellow_s + self.all_red_s), 1)

    def get_signal_timings(self, num_intersections: int = 3) -> List[Dict[str, Any]]:
        """
        Fixed time controller has static splits and zero offset coordination.
        All signals operate independently with 0s offset.
        """
        timings = []
        for i in range(num_intersections):
            timings.append({
                "intersection_id": f"INT_{i+1}",
                "cycle_length": self.cycle_length_s,
                "green_duration": self.green_s,
                "yellow_duration": self.yellow_s,
                "all_red_duration": self.all_red_s,
                "offset_s": 0.0,  # Uncoordinated 0s offset
                "controller_type": "FIXED_TIME"
            })
        return timings

    def get_phase_at_time(self, current_time_s: float, offset_s: float = 0.0) -> Dict[str, Any]:
        """
        Determines current phase and remaining seconds for fixed timing cycle.
        """
        cycle_pos = (current_time_s - offset_s) % self.cycle_length_s
        if cycle_pos < 0:
            cycle_pos += self.cycle_length_s

        if cycle_pos < self.green_s:
            return {
                "phase": "GREEN",
                "time_remaining": round(self.green_s - cycle_pos, 1)
            }
        elif cycle_pos < (self.green_s + self.yellow_s):
            return {
                "phase": "YELLOW",
                "time_remaining": round((self.green_s + self.yellow_s) - cycle_pos, 1)
            }
        else:
            return {
                "phase": "RED",
                "time_remaining": round(self.cycle_length_s - cycle_pos, 1)
            }
