import dotenv
import os
import datetime
import logging
import mysql.connector
from mysql.connector import errorcode, pooling
from fastapi import FastAPI, HTTPException, status, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import jwt
from passlib.context import CryptContext

dotenv.load_dotenv()

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI()

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

origins = [
    "http://localhost:8080",
    "http://127.0.0.1:8080",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type", "Authorization"],
)

# Connection pool instead of shared cursor
db_config = {
    "user": os.environ["MYSQL_USER"],
    "password": os.environ["MYSQL_PASSWORD"],
    "host": os.environ["MYSQL_HOST"],
    "database": os.environ["MYSQL_DB"],
}

try:
    pool = pooling.MySQLConnectionPool(
        pool_name="voting_pool", pool_size=5, **db_config
    )
except mysql.connector.Error as err:
    if err.errno == errorcode.ER_ACCESS_DENIED_ERROR:
        logger.error("Invalid MySQL username or password")
    elif err.errno == errorcode.ER_BAD_DB_ERROR:
        logger.error("Database does not exist")
    else:
        logger.error(f"MySQL error: {err}")
    raise


class LoginRequest(BaseModel):
    voter_id: str
    password: str


@app.post("/login")
async def login(login_req: LoginRequest):
    voter_id = login_req.voter_id.strip()
    password = login_req.password

    if not voter_id or not password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Voter ID and password are required",
        )

    role = await get_role(voter_id, password)

    token = jwt.encode(
        {
            "voter_id": voter_id,
            "role": role,
            "exp": datetime.datetime.utcnow() + datetime.timedelta(hours=2),
        },
        os.environ["SECRET_KEY"],
        algorithm="HS256",
    )

    return {"token": token, "role": role}


async def get_role(voter_id: str, password: str) -> str:
    cnx = pool.get_connection()
    try:
        cursor = cnx.cursor()
        cursor.execute(
            "SELECT password_hash, role FROM voters WHERE voter_id = %s", (voter_id,)
        )
        row = cursor.fetchone()
        cursor.close()

        if not row:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid voter ID or password",
            )

        stored_hash, role = row

        if not pwd_context.verify(password, stored_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid voter ID or password",
            )

        return role
    except HTTPException:
        raise
    except mysql.connector.Error as err:
        logger.error(f"Database error: {err}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Database error",
        )
    finally:
        cnx.close()


@app.get("/health")
async def health():
    return {"status": "ok"}
