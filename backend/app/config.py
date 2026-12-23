from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)

class Settings(BaseSettings):
    PROJECT_NAME: str = "GreenWave AI"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    API_PREFIX: str = "/api"
    PORT: int = 8000
    CORS_ORIGINS: str = "*"
    EDGE_API_TOKEN: str = ""
    
    # Database
    DATA_DIR: Path = DATA_DIR
    DATABASE_URL: str = f"sqlite:///{DATA_DIR / 'greenwave.db'}"
    
    # Arterial Corridor Defaults
    DEFAULT_CYCLE_LENGTH_S: float = 80.0
    DEFAULT_SPEED_LIMIT_KMH: float = 40.0
    DEFAULT_DISTANCE_S1_S2_M: float = 400.0
    DEFAULT_DISTANCE_S2_S3_M: float = 450.0
    
    # Safety Timing Standards (MUTCD / ITE compliance)
    MIN_GREEN_TIME_S: float = 10.0
    MAX_GREEN_TIME_S: float = 65.0
    YELLOW_CHANGE_S: float = 3.5
    ALL_RED_CLEARANCE_S: float = 2.0
    MIN_PEDESTRIAN_CLEARANCE_S: float = 15.0
    
    # UA-DETRAC Dataset Directory
    DATASET_DIR: Path = BASE_DIR.parent / "datasets" / "UA-DETRAC"
    UPLOAD_DIR: Path = DATA_DIR / "uploads"
    EVIDENCE_DIR: Path = DATA_DIR / "evidence"
    
    # Computer Vision
    YOLO_MODEL_NAME: str = "yolov8n.pt"
    CONFIDENCE_THRESHOLD: float = 0.35

    # Hardware Prototype (NodeMCU ESP8266 - configured via .env)
    NODEMCU_URL: str = ""
    
    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR.parent / ".env"),
        case_sensitive=True,
        extra="ignore",
    )

settings = Settings()
settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
settings.EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
settings.DATASET_DIR.mkdir(parents=True, exist_ok=True)
