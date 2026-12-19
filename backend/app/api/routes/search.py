from datetime import date as Date

from fastapi import APIRouter

from app.schemas.search import Area, HotelSearchResponse
from app.services import plan_service

router = APIRouter()


@router.get("/hotels", response_model=HotelSearchResponse)
def search_hotels(area: Area, date: Date) -> HotelSearchResponse:
    result = plan_service.search_hotels(area, date)
    return HotelSearchResponse(**result)
