from asyncio import Event
from collections.abc import Iterator
from contextlib import contextmanager
from uuid import UUID

from fastapi import Request


class GameEvents:
    """Coalesce changes for each socket on the app's event loop."""

    def __init__(self) -> None:
        self._listeners: dict[UUID, set[Event]] = {}

    @contextmanager
    def subscribe(self, room_id: UUID) -> Iterator[Event]:
        listeners = self._listeners.setdefault(room_id, set())
        changed = Event()
        listeners.add(changed)
        try:
            yield changed
        finally:
            listeners.remove(changed)
            if not listeners:
                del self._listeners[room_id]

    def publish(self, room_id: UUID) -> None:
        for listener in self._listeners.get(room_id, ()):
            listener.set()


def get_game_events(request: Request) -> GameEvents:
    return request.app.state.game_events
