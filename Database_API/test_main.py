"""Tests for the FastAPI voter authentication service."""
import pytest
from unittest.mock import patch, MagicMock
from fastapi.testclient import TestClient


# Mock the database pool before importing app
with patch("mysql.connector.pooling.MySQLConnectionPool"):
    from main import app, pwd_context

client = TestClient(app)


def test_login_missing_fields():
    """Should reject login with missing fields."""
    response = client.post("/login", json={"voter_id": "V001"})
    assert response.status_code == 422

    response = client.post("/login", json={"password": "pass123"})
    assert response.status_code == 422


def test_login_empty_fields():
    """Should reject login with empty voter_id."""
    response = client.post("/login", json={"voter_id": "  ", "password": "pass123"})
    assert response.status_code == 400


@patch("main.pool")
def test_login_invalid_credentials(mock_pool):
    """Should reject login with wrong credentials."""
    mock_conn = MagicMock()
    mock_cursor = MagicMock()
    mock_pool.get_connection.return_value = mock_conn
    mock_conn.cursor.return_value = mock_cursor
    mock_cursor.fetchone.return_value = None

    response = client.post("/login", json={"voter_id": "V999", "password": "wrong"})
    assert response.status_code == 401
    assert "Invalid voter ID or password" in response.json()["detail"]


@patch("main.pool")
def test_login_success(mock_pool):
    """Should return JWT token on successful login."""
    hashed = pwd_context.hash("correct_password")
    mock_conn = MagicMock()
    mock_cursor = MagicMock()
    mock_pool.get_connection.return_value = mock_conn
    mock_conn.cursor.return_value = mock_cursor
    mock_cursor.fetchone.return_value = (hashed, "user")

    response = client.post(
        "/login", json={"voter_id": "V001", "password": "correct_password"}
    )
    assert response.status_code == 200
    data = response.json()
    assert "token" in data
    assert data["role"] == "user"

    # Verify token does NOT contain password
    import jwt, os
    decoded = jwt.decode(data["token"], os.environ.get("SECRET_KEY", "test"), algorithms=["HS256"])
    assert "password" not in decoded
    assert decoded["voter_id"] == "V001"
    assert decoded["role"] == "user"
    assert "exp" in decoded


@patch("main.pool")
def test_login_wrong_password(mock_pool):
    """Should reject login with wrong password even if voter_id exists."""
    hashed = pwd_context.hash("correct_password")
    mock_conn = MagicMock()
    mock_cursor = MagicMock()
    mock_pool.get_connection.return_value = mock_conn
    mock_conn.cursor.return_value = mock_cursor
    mock_cursor.fetchone.return_value = (hashed, "user")

    response = client.post(
        "/login", json={"voter_id": "V001", "password": "wrong_password"}
    )
    assert response.status_code == 401


def test_health_endpoint():
    """Health check should return ok."""
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_login_get_not_allowed():
    """GET /login should not be allowed (must use POST)."""
    response = client.get("/login")
    assert response.status_code == 405
