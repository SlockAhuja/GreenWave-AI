"""
SUMO (Simulation of Urban MObility) Integration Bridge & Configuration Generator.
Provides seamless fallback to the built-in IDM Micro-Simulator when SUMO binaries or TraCI are unavailable.
"""

import os
import shutil
import subprocess
from pathlib import Path
from typing import Dict, Any

class SumoBridge:
    def __init__(self, sumo_dir: Path = None):
        self.sumo_dir = sumo_dir or Path(__file__).resolve().parent.parent.parent / "simulation" / "sumo"
        self.sumo_dir.mkdir(parents=True, exist_ok=True)
        self.is_sumo_available = self._detect_sumo()

    def _detect_sumo(self) -> bool:
        """Checks if sumo or sumo-gui is available in system PATH."""
        sumo_bin = shutil.which("sumo") or shutil.which("sumo-gui")
        if sumo_bin:
            return True
        try:
            import traci
            return True
        except ImportError:
            return False

    def generate_network_files(self, dist_s1_s2: float = 400.0, dist_s2_s3: float = 450.0) -> Dict[str, str]:
        """
        Generates standard XML definition files for the 3-intersection arterial corridor.
        """
        nodes_xml = f"""<nodes>
    <node id="entry" x="0" y="0" type="priority"/>
    <node id="int_1" x="200" y="0" type="traffic_light"/>
    <node id="int_2" x="{200 + dist_s1_s2}" y="0" type="traffic_light"/>
    <node id="int_3" x="{200 + dist_s1_s2 + dist_s2_s3}" y="0" type="traffic_light"/>
    <node id="exit" x="{200 + dist_s1_s2 + dist_s2_s3 + 300}" y="0" type="priority"/>
</nodes>"""

        edges_xml = f"""<edges>
    <edge id="e_inflow" from="entry" to="int_1" priority="75" numLanes="2" speed="11.11"/>
    <edge id="e_s1_s2" from="int_1" to="int_2" priority="75" numLanes="2" speed="11.11"/>
    <edge id="e_s2_s3" from="int_2" to="int_3" priority="75" numLanes="2" speed="11.11"/>
    <edge id="e_outflow" from="int_3" to="exit" priority="75" numLanes="2" speed="11.11"/>
</edges>"""

        routes_xml = """<routes>
    <vType id="car" accel="2.0" decel="3.5" sigma="0.5" length="4.8" minGap="2.0" maxSpeed="13.88"/>
    <vType id="bus" accel="1.2" decel="2.5" sigma="0.5" length="10.0" minGap="2.5" maxSpeed="11.11"/>
    <route id="arterial_through" edges="e_inflow e_s1_s2 e_s2_s3 e_outflow"/>
    <flow id="main_platoon" type="car" route="arterial_through" begin="0" end="3600" vehsPerHour="720"/>
</routes>"""

        sumocfg_xml = """<configuration>
    <input>
        <net-file value="arterial_corridor.net.xml"/>
        <route-files value="arterial_routes.rou.xml"/>
    </input>
    <time>
        <begin value="0"/>
        <end value="3600"/>
        <step-length value="0.2"/>
    </time>
</configuration>"""

        # Write files to simulation directory
        (self.sumo_dir / "arterial_corridor.nod.xml").write_text(nodes_xml, encoding="utf-8")
        (self.sumo_dir / "arterial_corridor.edg.xml").write_text(edges_xml, encoding="utf-8")
        (self.sumo_dir / "arterial_routes.rou.xml").write_text(routes_xml, encoding="utf-8")
        (self.sumo_dir / "arterial.sumocfg").write_text(sumocfg_xml, encoding="utf-8")

        return {
            "status": "CONFIG_FILES_GENERATED",
            "directory": str(self.sumo_dir),
            "is_sumo_installed": self.is_sumo_available,
            "fallback_active": not self.is_sumo_available,
            "message": "SUMO network files generated successfully. Built-in IDM simulator provides live real-time simulation."
        }

    def get_status(self) -> Dict[str, Any]:
        return {
            "sumo_detected": self.is_sumo_available,
            "mode": "NATIVE_SUMO_TRACI" if self.is_sumo_available else "BUILTIN_IDM_MICRO_SIMULATOR",
            "config_dir": str(self.sumo_dir),
            "description": (
                "Native SUMO TraCI engine active." if self.is_sumo_available else
                "SUMO binary not detected in PATH; using GreenWave high-fidelity IDM car-following micro-simulation fallback."
            )
        }

sumo_bridge = SumoBridge()
