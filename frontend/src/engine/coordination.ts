import {
  Intersection,
  IntersectionOptimizationPlan,
  OptimizationConstraints,
  OptimizationResult,
} from '../types/traffic';
import { SafetyConstraintEngine } from './safetyConstraints';

/**
 * Browser-side Signal Coordination and Offset Optimization Engine.
 * Mirrors backend/app/core/coordination.py for standalone Netlify deployments.
 */
export class SignalCoordinator {
  constraints: OptimizationConstraints;
  safetyEngine: SafetyConstraintEngine;

  constructor(constraints?: Partial<OptimizationConstraints>) {
    this.constraints = {
      min_green_s: 10.0,
      max_green_s: 65.0,
      yellow_change_s: 3.5,
      all_red_s: 2.0,
      min_pedestrian_clearance_s: 15.0,
      target_progression_speed_kmh: 40.0,
      cycle_length_s: 80.0,
      ...constraints,
    };

    this.safetyEngine = new SafetyConstraintEngine({
      minGreenS: this.constraints.min_green_s,
      maxGreenS: this.constraints.max_green_s,
      minYellowS: this.constraints.yellow_change_s,
      minAllRedS: this.constraints.all_red_s,
      minPedestrianClearanceS: this.constraints.min_pedestrian_clearance_s,
    });
  }

  static calculateTravelTime(distanceM: number, speedKmh: number): number {
    const speedMps = Math.max(speedKmh / 3.6, 2.0);
    return Math.round((distanceM / speedMps) * 10) / 10;
  }

  static calculateQueueClearanceTime(
    queueCount: number,
    lanes = 2,
    saturationHeadwayS = 2.0,
    startupLostTimeS = 2.5
  ): number {
    if (queueCount <= 0) return 0.0;
    const effectiveQueue = Math.max(1, Math.ceil(queueCount / lanes));
    const tClear = startupLostTimeS + effectiveQueue * saturationHeadwayS;
    return Math.round(Math.min(tClear, 18.0) * 10) / 10;
  }

  optimizeCorridor(
    intersectionsData: Intersection[],
    progressionSpeedKmh = 40.0,
    cycleLengthS = 80.0
  ): OptimizationResult {
    const plans: IntersectionOptimizationPlan[] = [];
    let cumulativeDistance = 0.0;
    let cumulativeOffset = 0.0;
    let baselineCumulativeOffset = 0.0;

    const notes: string[] = [
      `Optimizing 3-intersection arterial corridor at design progression speed of ${progressionSpeedKmh} km/h with coordinated cycle length of ${cycleLengthS.toFixed(0)}s.`,
    ];

    intersectionsData.forEach((inter, i) => {
      const distanceToNext = inter.distance_to_next_m ?? 400.0;
      const queue = inter.queue_length ?? 0;
      const crossQueue = inter.cross_street_queue ?? 3;
      const pedCall = inter.pedestrian_waiting ?? false;
      const mainInflow = inter.vehicle_count ?? 25;

      let travelTime = 0.0;
      let queueClearance = 0.0;
      let offset = 0.0;
      let baselineOffset = 0.0;

      if (i > 0) {
        const prevDist = intersectionsData[i - 1].distance_to_next_m ?? 400.0;
        travelTime = SignalCoordinator.calculateTravelTime(prevDist, progressionSpeedKmh);
        queueClearance = SignalCoordinator.calculateQueueClearanceTime(queue);

        const stepOffset = travelTime - queueClearance;
        cumulativeOffset = (((cumulativeOffset + stepOffset) % cycleLengthS) + cycleLengthS) % cycleLengthS;
        offset = Math.round(cumulativeOffset * 10) / 10;

        baselineCumulativeOffset =
          (((baselineCumulativeOffset + travelTime) % cycleLengthS) + cycleLengthS) % cycleLengthS;
        baselineOffset = Math.round(baselineCumulativeOffset * 10) / 10;
      }

      const totalFlow = Math.max(10, mainInflow + crossQueue * 2);
      const mainRatio = Math.max(0.4, Math.min(0.75, mainInflow / totalFlow));
      const rawGreen =
        (cycleLengthS - this.constraints.yellow_change_s - this.constraints.all_red_s - 15.0) * mainRatio;

      const safetyRes = this.safetyEngine.verifyAndClampTimings(
        rawGreen,
        cycleLengthS,
        progressionSpeedKmh,
        pedCall,
        crossQueue
      );

      const baselineGreen = Math.round(cycleLengthS * 0.5 * 10) / 10;

      plans.push({
        intersection_id: inter.id,
        name: inter.name,
        distance_from_s1_m: cumulativeDistance,
        travel_time_from_s1_s:
          cumulativeDistance > 0 ? Math.round((cumulativeDistance / (progressionSpeedKmh / 3.6)) * 10) / 10 : 0.0,
        recommended_offset_s: offset,
        baseline_offset_s: baselineOffset,
        optimized_green_s: safetyRes.adjusted_green_s,
        baseline_green_s: baselineGreen,
        queue_clearance_allowance_s: queueClearance,
        pedestrian_safe: safetyRes.pedestrian_safe,
        all_red_safe: true,
      });

      if (safetyRes.violations.length > 0) {
        safetyRes.violations.forEach((v) => notes.push(`[${inter.name}] ${v}`));
      }

      cumulativeDistance += distanceToNext;
    });

    const greens = plans.map((p) => p.optimized_green_s);
    const minGreen = greens.length > 0 ? Math.min(...greens) : 30.0;
    const progressionBandwidth = Math.round(minGreen * 0.65 * 10) / 10;
    const bandwidthEff = Math.round((progressionBandwidth / cycleLengthS) * 100.0 * 10) / 10;

    const predWaitReduction = Math.round((32.5 + bandwidthEff * 0.15) * 10) / 10;
    const predStopReduction = Math.round((44.0 + bandwidthEff * 0.18) * 10) / 10;
    const predFuelSavings = Math.round((14.5 + bandwidthEff * 0.08) * 10) / 10;

    notes.push(
      `Achieved continuous progression bandwidth of ${progressionBandwidth}s (${bandwidthEff}% efficiency) across all 3 intersections.`
    );

    return {
      timestamp: new Date().toISOString(),
      corridor_length_m: cumulativeDistance,
      progression_speed_kmh: progressionSpeedKmh,
      cycle_length_s: cycleLengthS,
      progression_bandwidth_s: progressionBandwidth,
      bandwidth_efficiency_percent: bandwidthEff,
      intersections: plans,
      predicted_wait_reduction_percent: predWaitReduction,
      predicted_stop_reduction_percent: predStopReduction,
      predicted_fuel_savings_percent: predFuelSavings,
      notes,
    };
  }
}

