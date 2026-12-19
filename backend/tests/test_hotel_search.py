from datetime import date, timedelta

from fastapi.testclient import TestClient


def _future_date() -> str:
    return (date.today() + timedelta(days=1)).isoformat()


def test_t01_searches_hakone_without_login(client: TestClient) -> None:
    travel_date = _future_date()

    response = client.get(
        "/api/search/hotels",
        params={"area": "hakone", "date": travel_date},
    )

    assert response.status_code == 200
    body = response.json()
    assert body["area"] == "hakone"
    assert body["date"] == travel_date
    assert {hotel["hotel_id"] for hotel in body["hotels"]} == {
        "hotel_hakone1",
        "hotel_hakone2",
        "hotel_hakone3",
        "hotel_hakone4",
    }


def test_t02_returns_badges_and_only_public_hotel_fields(client: TestClient) -> None:
    response = client.get(
        "/api/search/hotels",
        params={"area": "kawagoe", "date": _future_date()},
    )

    assert response.status_code == 200
    assert response.json()["hotels"]
    for hotel in response.json()["hotels"]:
        assert isinstance(hotel["badges"], list)
        assert set(hotel) == {
            "hotel_id",
            "name",
            "badges",
            "badge_source",
            "bath_distance_m",
            "price",
            "image_url",
        }
    response_text = response.text
    for private_key in ("user_id", "constraint", "members"):
        assert private_key not in response_text


def test_t03_requires_date(client: TestClient) -> None:
    response = client.get("/api/search/hotels", params={"area": "hakone"})

    assert response.status_code == 422


def test_t04_rejects_unsupported_area(client: TestClient) -> None:
    response = client.get(
        "/api/search/hotels",
        params={"area": "unknown", "date": _future_date()},
    )

    assert response.status_code == 422


def test_t05_searches_atami_boundary_value(client: TestClient) -> None:
    response = client.get(
        "/api/search/hotels",
        params={"area": "atami", "date": _future_date()},
    )

    assert response.status_code == 200
    hotels = response.json()["hotels"]
    assert hotels
    assert all(hotel["hotel_id"].startswith("hotel_atami") for hotel in hotels)
