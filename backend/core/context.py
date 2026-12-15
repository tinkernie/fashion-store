"""Request-scoped context shared by middleware, logging, tasks, and audit hooks."""

from contextvars import ContextVar

request_id_ctx = ContextVar("request_id", default="-")
current_request_ctx = ContextVar("current_request", default=None)


def get_request_id() -> str:
    return request_id_ctx.get() or "-"


def set_request_id(value: str):
    return request_id_ctx.set(value or "-")


def reset_request_id(token) -> None:
    request_id_ctx.reset(token)


def get_current_request():
    return current_request_ctx.get()


def set_current_request(request):
    return current_request_ctx.set(request)


def reset_current_request(token) -> None:
    current_request_ctx.reset(token)
