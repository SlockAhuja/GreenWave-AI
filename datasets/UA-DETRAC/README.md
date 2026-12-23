# UA-DETRAC Benchmark Dataset Integration Guide

## 1\. Overview

**UA-DETRAC** (*University at Albany - DEtection and TRACking*) is a large-scale real-world multi-object detection and tracking benchmark dataset recorded by high-definition traffic monitoring cameras across various Beijing and Albany road intersections under complex lighting and weather conditions.

* **Official Web Portal**: [https://detrac-db.rit.albany.edu/](https://detrac-db.rit.albany.edu/)
* **Total Footage**: Over 140,000 frames spanning 100 video sequences.
* **Annotated Vehicle Objects**: 1.21 million bounding boxes.
* **Classes Supported**: `car`, `bus`, `van`, `others` (light freight).

\---

## 2\. Important Architectural Distinction: Traffic Violations vs Tracking

> \\\*\\\*Critical Research Context:\\\*\\\*
> UA-DETRAC is \\\*\\\*strictly a vehicle detection and tracking dataset\\\*\\\*. It does not provide annotations for traffic light signals, phase timers, or red-light violations.

In **GreenWave AI**, violation detection is implemented as a specialized **correlated decision engine**:

1. **Visual Vehicle Trajectory**: Sourced from camera feeds, uploaded videos, or UA-DETRAC tracking bounding boxes.
2. **Virtual Calibrated Stop Line**: Geometric coordinates defined on the camera image plane (`\\\[x1, y1] -> \\\[x2, y2]`).
3. **Signal State Telemetry**: Phase status (`GREEN`, `YELLOW`, `RED`) from the signal controller.
4. **Human Review Workflow**: Detections are flagged as **Potential Violations** with confidence scores and evidence thumbnails. Automated guilt attribution is strictly prohibited.

\---

## 3\. How to Download and Configure UA-DETRAC

### Step A: Download Sequence Images

1. Visit the [UA-DETRAC Download Page](https://detrac-db.rit.albany.edu/download) and create a research account.
2. Download one or more of the benchmark packages:

   * `DETRAC-train-data.zip` (\~14 GB) or single test sequence packs (e.g. `MVI\\\_20011`, `MVI\\\_40131`).
3. Extract the sequence folders into this directory:

```text
   c:\\\\Slock\\\\Sem\\\_5\\\\AMP\\\\datasets\\\\UA-DETRAC\\\\
   ├── MVI\\\_20011\\\\
   │   ├── img00001.jpg
   │   ├── img00002.jpg
   │   └── ...
   └── MVI\\\_40131\\\\
       ├── img00001.jpg
       └── ...
   ```

### Step B: Download XML Annotations

1. Download `DETRAC-Train-Annotations-XML.zip` from the official portal.
2. Extract the corresponding XML files into `datasets/UA-DETRAC/` (e.g., `MVI\\\_20011.xml`).
3. GreenWave AI's `UaDetracLoader` (`backend/app/cv/uadetrac\\\_loader.py`) will automatically parse target bounding boxes, vehicle types, occlusion ratios, and frame numbers.

\---

## 4\. Fallback Mode

If the dataset has not yet been downloaded, GreenWave AI automatically activates the **Simulated Data Mode**:

* Video Player streams a synthetic arterial road sequence with animated cars, buses, and stop lines.
* Explicit status labels indicate `SIMULATED\\\_CV\\\_FALLBACK` or `LIVE\\\_MICRO\\\_SIMULATION`.
* Simulated data is never presented as real camera measurements.

