/**
 * Safety Constraints Enforcement for Traffic Signal Operations (TypeScript port).
 * Compliant with FHWA & ITE kinematic timing standards.
 */

export interface SafetyVerificationResult {
  is_safe: boolean;
  adjusted_green_s: number;
  yellow_interval_s: number;
  all_red_interval_s: number;
  pedestrian_safe: boolean;
  violations: string[];
}

export class SafetyConstraintEngine {
  minGreenS: number;
  maxGreenS: number;
  minYellowS: number;
  minAllRedS: number;
  minPedestrianClearanceS: number;
  minCrossStreetGreenS: number;

  constructor({
    minGreenS = 10.0,
    maxGreenS = 65.0,
    minYellowS = 3.0,
    minAllRedS = 2.0,
    minPedestrianClearanceS = 15.0,
    minCrossStreetGreenS = 12.0,
  } = {}) {
    this.minGreenS = minGreenS;
    this.maxGreenS = maxGreenS;
    this.minYellowS = minYellowS;
    this.minAllRedS = minAllRedS;
    this.minPedestrianClearanceS = minPedestrianClearanceS;
    this.minCrossStreetGreenS = minCrossStreetGreenS;
  }

  calculateIteYellow(approachSpeedKmh: number, gradePercent = 0.0): number {
    const tr = 1.0;
    const a = 3.05;
    const v = approachSpeedKmh / 3.6;
    const y = tr + v / (2.0 * a + 2.0 * 9.81 * (gradePercent / 100.0));
    return Math.max(this.minYellowS, Math.round(y * 10) / 10);
  }

  calculateIteAllRed(intersectionWidthM = 18.0, approachSpeedKmh = 40.0): number {
    const L = 6.0;
    const v = Math.max(approachSpeedKmh / 3.6, 5.0);
    const r = (intersectionWidthM + L) / v;
    return Math.max(this.minAllRedS, Math.round(r * 10) / 10);
  }

  verifyAndClampTimings(
    proposedGreenS: number,
    cycleLengthS: number,
    approachSpeedKmh = 40.0,
    pedestrianCall = false,
    crossStreetQueue = 0
  ): SafetyVerificationResult {
    const violations: string[] = [];
    let isSafe = true;

    const yellow = this.calculateIteYellow(approachSpeedKmh);
    const allRed = this.calculateIteAllRed(18.0, approachSpeedKmh);

    const minCrossTotal = this.minCrossStreetGreenS + yellow + allRed;
    const maxAllowableGreen = Math.min(
      cycleLengthS - (yellow + allRed + minCrossTotal),
      this.maxGreenS
    );

    let green = proposedGreenS;

    if (green < this.minGreenS) {
      violations.push(`Proposed green ${green.toFixed(1)}s is below minimum ${this.minGreenS.toFixed(1)}s.`);
      green = this.minGreenS;
      isSafe = false;
    }

    if (green > maxAllowableGreen) {
      violations.push(
        `Proposed green ${green.toFixed(1)}s exceeds safe clearance limit ${maxAllowableGreen.toFixed(1)}s (starves cross-street queue=${crossStreetQueue}).`
      );
      green = maxAllowableGreen;
      isSafe = false;
    }

    let pedSafe = true;
    if (pedestrianCall && green < this.minPedestrianClearanceS) {
      violations.push(
        `Green interval ${green.toFixed(1)}s insufficient for active pedestrian call (requires ${this.minPedestrianClearanceS.toFixed(1)}s).`
      );
      green = Math.max(green, this.minPedestrianClearanceS);
      pedSafe = false;
    }

    return {
      is_safe: isSafe && pedSafe,
      adjusted_green_s: Math.round(green * 10) / 10,
      yellow_interval_s: yellow,
      all_red_interval_s: allRed,
      pedestrian_safe: pedSafe,
      violations,
    };
  }
}

