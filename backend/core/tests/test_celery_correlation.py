from core.context import get_request_id, reset_request_id, set_request_id
from config.celery import attach_request_id_to_headers, restore_request_id_for_task, reset_request_id_for_task


class _Task:
    class Request:
        headers = {}

    request = Request()


def test_request_id_is_attached_to_task_headers():
    token = set_request_id("req-celery-1")
    try:
        headers = {}
        attach_request_id_to_headers(headers=headers)
        assert headers["request_id"] == "req-celery-1"
    finally:
        reset_request_id(token)


def test_task_prerun_restores_request_id_and_postrun_resets():
    task = _Task()
    task.request.headers = {"request_id": "task-req-9"}
    restore_request_id_for_task(task=task)
    try:
        assert get_request_id() == "task-req-9"
    finally:
        reset_request_id_for_task(task=task)
    assert get_request_id() == "-"
