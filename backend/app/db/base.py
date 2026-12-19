from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """Base class that every ORM model inherits from.

    Alembic reads Base.metadata to autogenerate migrations, so new models
    must be imported somewhere that runs before migration generation.
    """
