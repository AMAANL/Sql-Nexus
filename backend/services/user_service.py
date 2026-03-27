import uuid

from sqlalchemy import insert, select

from core.database import get_engine
from core.reporting_tables import reporting_metadata, users_table
from models.schema import UserContext
from utils.errors import ApplicationError


DEFAULT_USERS = [
    {"id": str(uuid.uuid4()), "username": "admin", "role": "admin"},
    {"id": str(uuid.uuid4()), "username": "analyst", "role": "analyst"},
    {"id": str(uuid.uuid4()), "username": "viewer", "role": "viewer"},
]


class UserService:
    def __init__(self) -> None:
        self.engine = get_engine()

    def ensure_tables(self) -> None:
        reporting_metadata.create_all(self.engine, tables=[users_table], checkfirst=True)
        with self.engine.begin() as connection:
            existing = connection.execute(select(users_table.c.username)).scalars().all()
            existing_set = set(existing)
            missing = [user for user in DEFAULT_USERS if user["username"] not in existing_set]
            if missing:
                connection.execute(insert(users_table), missing)

    def get_or_create_user(self, username: str, role: str | None = None) -> UserContext:
        with self.engine.begin() as connection:
            row = connection.execute(select(users_table).where(users_table.c.username == username)).mappings().first()
            if row is None:
                new_user = {
                    "id": str(uuid.uuid4()),
                    "username": username,
                    "role": role or "viewer",
                }
                connection.execute(insert(users_table).values(**new_user))
                row = connection.execute(
                    select(users_table).where(users_table.c.username == username)
                ).mappings().one()
        return UserContext(**dict(row))

    def require_role(self, user: UserContext, allowed_roles: set[str], message: str) -> None:
        if user.role not in allowed_roles:
            raise ApplicationError(message, status_code=403)
