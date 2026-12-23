from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from datetime import datetime
from typing import List, Optional
from pathlib import Path
from app.database import get_db
from app.config import settings
from app.models.db_models import ViolationRecordModel
from app.models.schemas import ViolationResponse, ViolationUpdate
from app.core.simulation_engine import corridor_sim

router = APIRouter(prefix="/violations", tags=["Violations & Review"])

@router.get("", response_model=List[ViolationResponse])
def get_violations(
    status: Optional[str] = None,
    intersection_id: Optional[str] = None,
    db: Session = Depends(get_db)
):
    # Synchronize any new runtime simulation violations into database
    for v in corridor_sim.potential_violations:
        existing = db.query(ViolationRecordModel).filter(
            ViolationRecordModel.intersection_id == v["intersection_id"],
            ViolationRecordModel.speed_kmh == v["speed_kmh"]
        ).first()
        if not existing:
            rec = ViolationRecordModel(
                intersection_id=v["intersection_id"],
                vehicle_class=v["vehicle_class"],
                speed_kmh=v["speed_kmh"],
                signal_state=v["signal_state"],
                confidence=v["confidence"],
                stop_line_distance_m=v["stop_line_distance_m"],
                status=v["status"],
                evidence_image_path=v.get("evidence_image_path", ""),
                reviewer_notes=v["reviewer_notes"]
            )
            db.add(rec)
    db.commit()

    query = db.query(ViolationRecordModel)
    if status:
        query = query.filter(ViolationRecordModel.status == status)
    if intersection_id:
        query = query.filter(ViolationRecordModel.intersection_id == intersection_id)
    
    records = query.order_by(ViolationRecordModel.timestamp.desc()).all()
    return records

@router.patch("/{violation_id}", response_model=ViolationResponse)
def update_violation_status(
    violation_id: int,
    update_data: ViolationUpdate,
    db: Session = Depends(get_db)
):
    record = db.query(ViolationRecordModel).filter(ViolationRecordModel.id == violation_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Violation record not found")

    record.status = update_data.status
    if update_data.reviewer_notes:
        record.reviewer_notes = update_data.reviewer_notes
    record.reviewed_at = datetime.utcnow()
    db.commit()
    db.refresh(record)
    return record

@router.get("/evidence/{filename}")
def get_evidence_image(filename: str):
    safe_name = Path(filename).name
    file_path = settings.EVIDENCE_DIR / safe_name
    if not file_path.exists():
        # Fallback to sample or 404
        raise HTTPException(status_code=404, detail="Evidence frame file not found")
    return FileResponse(str(file_path), media_type="image/jpeg")
