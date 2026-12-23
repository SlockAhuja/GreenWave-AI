import uvicorn
import os
import sys
from pathlib import Path

# Add backend directory to sys.path so 'app' module resolves correctly
backend_dir = Path(__file__).resolve().parent
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

if __name__ == "__main__":
    port = int(os.getenv("PORT", "8000"))
    host = os.getenv("HOST", "0.0.0.0" if "PORT" in os.environ else "127.0.0.1")
    uvicorn.run("app.main:app", host=host, port=port, reload=False)
