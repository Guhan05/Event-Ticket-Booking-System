"""Health routes."""
from fastapi import APIRouter

router = APIRouter()


@router.get("/health")
async def health():
    """Health check endpoint. Returns 200 with {"status":"ok"}."""
    return {"status": "ok"}