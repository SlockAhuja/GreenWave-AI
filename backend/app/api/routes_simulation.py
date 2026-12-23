import asyncio
from fastapi import APIRouter, Depends, BackgroundTasks
from sqlalchemy.orm import Session
from app.database import get_db
from app.core.simulation_engine import corridor_sim
from app.core.coordination import SignalCoordinator
from app.core.sumo_bridge import sumo_bridge
from app.models.schemas import (
    CorridorLiveState,
    SimulationConfig,
    OptimizationConstraints,
    OptimizationResult
)
from app.models.db_models import SimulationRunModel

router = APIRouter(prefix="", tags=["Simulation & Optimization"])

# Background simulation runner task
_sim_task = None

async def _simulation_loop():
    while corridor_sim.is_running:
        corridor_sim.step()
        await asyncio.sleep(corridor_sim.dt / max(0.1, corridor_sim.speed_factor))

@router.post("/simulation/start")
async def start_simulation():
    global _sim_task
    corridor_sim.is_running = True
    if _sim_task is None or _sim_task.done():
        _sim_task = asyncio.create_task(_simulation_loop())
    return {"status": "RUNNING", "message": "Simulation started."}

@router.post("/simulation/stop")
@router.post("/simulation/pause")
async def stop_simulation():
    corridor_sim.is_running = False
    return {"status": "PAUSED", "message": "Simulation paused."}

@router.post("/simulation/reset")
async def reset_simulation(db: Session = Depends(get_db)):
    # Record previous run summary in SQLite if completed vehicles existed
    state = corridor_sim.get_corridor_state()
    if state.completed_vehicle_count > 0:
        run_record = SimulationRunModel(
            scenario_name=state.scenario_name,
            controller_type=state.controller_type,
            total_vehicles=state.active_vehicle_count + state.completed_vehicle_count,
            completed_vehicles=state.completed_vehicle_count,
            avg_travel_time_s=state.avg_travel_time_s,
            avg_wait_time_s=state.avg_wait_time_s,
            total_stops=state.total_stops,
            stops_per_vehicle=round(state.total_stops / max(1, state.completed_vehicle_count), 2),
            throughput_vph=state.throughput_vph,
            max_queue_length=max(inter["queue_length"] for inter in corridor_sim.intersections),
            total_potential_violations=state.total_potential_violations
        )
        db.add(run_record)
        db.commit()

    corridor_sim.reset()
    return {"status": "RESET", "message": "Corridor simulation reset to initial state."}

@router.post("/simulation/step")
async def step_simulation():
    corridor_sim.step()
    return corridor_sim.get_corridor_state()

@router.post("/simulation/config")
async def update_simulation_config(config: SimulationConfig):
    corridor_sim.configure(config)
    return {"status": "UPDATED", "config": config, "state": corridor_sim.get_corridor_state()}

@router.get("/simulation/state", response_model=CorridorLiveState)
async def get_simulation_state():
    return corridor_sim.get_corridor_state()

@router.post("/optimization/run", response_model=OptimizationResult)
async def run_optimization(constraints: OptimizationConstraints = OptimizationConstraints()):
    coordinator = SignalCoordinator(constraints)
    result = coordinator.optimize_corridor(
        intersections_data=corridor_sim.intersections,
        progression_speed_kmh=constraints.target_progression_speed_kmh,
        cycle_length_s=constraints.cycle_length_s
    )
    # Apply optimized plan directly to corridor runtime
    if corridor_sim.config.controller_type == "COORDINATED_GREENWAVE":
        for i, plan in enumerate(result.intersections):
            corridor_sim.intersections[i]["offset_s"] = plan.recommended_offset_s
            corridor_sim.intersections[i]["green_duration"] = plan.optimized_green_s
            corridor_sim.intersections[i]["cycle_length"] = constraints.cycle_length_s
    return result

@router.get("/simulation/sumo/status")
async def get_sumo_status():
    return sumo_bridge.get_status()

@router.post("/simulation/sumo/generate")
async def generate_sumo_files():
    return sumo_bridge.generate_network_files(
        dist_s1_s2=corridor_sim.config.distance_s1_s2_m,
        dist_s2_s3=corridor_sim.config.distance_s2_s3_m
    )
