"""Auth service."""
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import IntegrityError
from app.schemas.user import UserCreate, UserLogin, UserOut, TokenPair
from app.models.user import User, UserRole
from app.repositories.user_repo import UserRepository
from app.core.security import hash_password, verify_password, create_access_token, create_refresh_token
from app.core.exceptions import EmailExistsError, InvalidCredentialsError
from app.core.config import get_settings


class AuthService:
    def __init__(self, user_repo: UserRepository):
        self.user_repo = user_repo
        self.settings = get_settings()

    async def register(self, user_data: UserCreate) -> UserOut:
        # Check if this is the admin bootstrap email
        is_admin = user_data.email.lower() == self.settings.ADMIN_BOOTSTRAP_EMAIL.lower()
        
        hashed_password = hash_password(user_data.password)
        user = User(
            email=user_data.email.lower(),
            hashed_password=hash_password(user_data.password),
            full_name=user_data.full_name,
            role=UserRole.ADMIN if is_admin else UserRole.USER,
        )
        try:
            user = await self.user_repo.create(user)
        except IntegrityError:
            raise EmailExistsError()
        return UserOut.model_validate(user)

    async def login(self, credentials: UserLogin) -> TokenPair:
        user = await self.user_repo.get_by_email(credentials.email.lower())
        if not user or not verify_password(credentials.password, user.hashed_password):
            raise InvalidCredentialsError()
        if not user.is_active:
            raise InvalidCredentialsError()

        access_token = self._create_access_token(user)
        refresh_token = self._create_refresh_token(user)
        return TokenPair(
            access_token=access_token,
            refresh_token=refresh_token,
            expires_in=self.settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        )

    def _create_access_token(self, user) -> str:
        from app.core.security import create_access_token
        return create_access_token(
            subject=str(user.id),
            email=user.email,
            role=user.role.value,
        )

    def _create_refresh_token(self, user) -> str:
        from app.core.security import create_refresh_token
        return create_refresh_token(
            subject=str(user.id),
            email=user.email,
            role=user.role.value,
        )