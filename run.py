"""Convenience launcher for the Freelance Project Hub FastAPI server."""

import uvicorn

from backend.config import get_env_settings

if __name__ == "__main__":
    settings = get_env_settings()
    uvicorn.run(
        "backend.main:app",
        host=settings["host"],
        port=settings["port"],
        reload=True,
    )
