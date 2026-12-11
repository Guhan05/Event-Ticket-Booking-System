"""Custom exception classes."""
from fastapi import HTTPException, status
from typing import Any, Optional


class APIError(HTTPException):
    """Base exception with standardized error format."""
    def __init__(
        self,
        status_code: int,
        code: str,
        message: str,
        details: Optional[Any] = None,
        headers: Optional[dict] = None,
    ):
        error_body = {"error": {"code": code, "message": message}}
        if details is not None:
            error_body["error"]["details"] = details
        super().__init__(status_code=status_code, detail=error_body, headers=headers)


class ValidationError(APIError):
    def __init__(self, message: str, details: Optional[Any] = None):
        super().__init__(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            code="VALIDATION_ERROR",
            message=message,
            details=details,
        )


class NotFoundError(APIError):
    def __init__(self, message: str = "Resource not found", details: Optional[Any] = None):
        super().__init__(
            status_code=status.HTTP_404_NOT_FOUND,
            code="NOT_FOUND",
            message=message,
            details=details,
        )


class ForbiddenError(APIError):
    def __init__(self, message: str = "Forbidden", details: Optional[Any] = None):
        super().__init__(
            status_code=status.HTTP_403_FORBIDDEN,
            code="FORBIDDEN",
            message=message,
            details=details,
        )


class ConflictError(APIError):
    def __init__(self, message: str, code: str = "CONFLICT", details: Optional[Any] = None):
        super().__init__(
            status_code=status.HTTP_409_CONFLICT,
            code=code,
            message=message,
            details=details,
        )


class UnauthorizedError(APIError):
    def __init__(self, message: str = "Unauthorized", code: str = "UNAUTHORIZED", details: Optional[Any] = None):
        super().__init__(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code=code,
            message=message,
            details=details,
            headers={"WWW-Authenticate": "Bearer"},
        )


class EmailExistsError(ConflictError):
    def __init__(self):
        super().__init__("Email already registered", "EMAIL_EXISTS")


class InvalidCredentialsError(APIError):
    def __init__(self):
        super().__init__(
            status_code=status.HTTP_401_UNAUTHORIZED,
            code="INVALID_CREDENTIALS",
            message="Invalid credentials",
            headers={"WWW-Authenticate": "Bearer"},
        )


class EventAlreadyStartedError(ConflictError):
    def __init__(self, message: str = "Event has already started"):
        super().__init__(message, "EVENT_ALREADY_STARTED")


class InsufficientInventoryError(ConflictError):
    def __init__(self, message: str):
        super().__init__(message, "INSUFFICIENT_INVENTORY")


class BookingAlreadyCancelledError(ConflictError):
    def __init__(self):
        super().__init__("Booking already cancelled", "BOOKING_ALREADY_CANCELLED")


class TotalSeatsBelowBookedError(ConflictError):
    def __init__(self, booked: int):
        super().__init__(f"Cannot reduce total_seats below {booked} (already booked)", "TOTAL_SEATS_BELOW_BOOKED")


class EventHasBookingsError(ConflictError):
    def __init__(self):
        super().__init__("Event has existing bookings", "EVENT_HAS_BOOKINGS")


class EventCodeExistsError(ConflictError):
    def __init__(self):
        super().__init__("Event code already exists", "EVENT_CODE_EXISTS")


class EventDateTimePastError(ValidationError):
    def __init__(self):
        super().__init__("Event datetime must be in the future")


class AdminRequiredError(APIError):
    def __init__(self):
        super().__init__(
            status_code=status.HTTP_403_FORBIDDEN,
            code="ADMIN_REQUIRED",
            message="Admin access required",
        )


class TokenExpiredError(UnauthorizedError):
    def __init__(self):
        super().__init__("Token has expired", "TOKEN_EXPIRED")


class TokenInvalidError(UnauthorizedError):
    def __init__(self):
        super().__init__("Token is invalid or tampered", "TOKEN_INVALID")


class RefreshTokenUsedError(UnauthorizedError):
    def __init__(self):
        super().__init__("Refresh token cannot be used as access token", "REFRESH_TOKEN_AS_ACCESS")