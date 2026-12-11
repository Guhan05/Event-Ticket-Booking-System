"""Custom exceptions."""
from fastapi import HTTPException, status


class ValidationError(HTTPException):
    def __init__(self, detail: str):
        super().__init__(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=detail, headers={"error_code": "VALIDATION_ERROR"})


class NotFoundError(HTTPException):
    def __init__(self, detail: str = "Resource not found"):
        super().__init__(status_code=status.HTTP_404_NOT_FOUND, detail=detail, headers={"error_code": "NOT_FOUND"})


class ForbiddenError(HTTPException):
    def __init__(self, detail: str = "Forbidden"):
        super().__init__(status_code=status.HTTP_403_FORBIDDEN, detail=detail, headers={"error_code": "FORBIDDEN"})


class ConflictError(HTTPException):
    def __init__(self, detail: str, code: str = "CONFLICT"):
        super().__init__(status_code=status.HTTP_409_CONFLICT, detail=detail, headers={"error_code": code})


class UnauthorizedError(HTTPException):
    def __init__(self, detail: str = "Unauthorized", code: str = "UNAUTHORIZED"):
        super().__init__(status_code=status.HTTP_401_UNAUTHORIZED, detail=detail, headers={"error_code": code, "WWW-Authenticate": "Bearer"})


class EventNotFoundError(NotFoundError):
    def __init__(self):
        super().__init__("Event not found")


class BookingNotFoundError(NotFoundError):
    def __init__(self):
        super().__init__("Booking not found")


class EventAlreadyStartedError(ConflictError):
    def __init__(self, detail: str = "Event has already started"):
        super().__init__(detail, "EVENT_ALREADY_STARTED")


class InsufficientInventoryError(ConflictError):
    def __init__(self, detail: str):
        super().__init__(detail, "INSUFFICIENT_INVENTORY")


class BookingAlreadyCancelledError(ConflictError):
    def __init__(self):
        super().__init__("Booking already cancelled", "BOOKING_ALREADY_CANCELLED")


class EmailExistsError(ConflictError):
    def __init__(self):
        super().__init__("Email already registered", "EMAIL_EXISTS")


class InvalidCredentialsError(UnauthorizedError):
    def __init__(self):
        super().__init__("Invalid credentials", "INVALID_CREDENTIALS")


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