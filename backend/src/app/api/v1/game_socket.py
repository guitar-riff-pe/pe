import asyncio
import json
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field, TypeAdapter
from starlette.concurrency import run_in_threadpool

from app.api.dependencies import Services, get_services
from app.api.game_events import GameEvents
from app.domain.errors import AppError, conflict
from app.schemas.room import StartRoundIn
from app.schemas.round import RiffIn, VoteIn, VoteOut, notes_in, own_riff_out, round_out

router = APIRouter()


class StartCommand(BaseModel):
    type: Literal["start_round"]
    request_id: int
    payload: StartRoundIn


class RiffCommand(BaseModel):
    type: Literal["save_riff"]
    request_id: int
    round_id: UUID
    payload: RiffIn


class VoteCommand(BaseModel):
    type: Literal["cast_vote"]
    request_id: int
    round_id: UUID
    payload: VoteIn


Command = StartCommand | RiffCommand | VoteCommand
_command = TypeAdapter(Annotated[Command, Field(discriminator="type")])


def live_state(
    services: Services, token: str, room_id: UUID
) -> tuple[UUID | None, str, float | None]:
    return services.round.live_state(services.session.current(token), room_id)


def execute_command(services: Services, token: str, room_id: UUID, command: Command) -> BaseModel:
    player = services.session.current(token)
    round_id, _, _ = services.round.live_state(player, room_id)
    if isinstance(command, StartCommand):
        return round_out(services.round.start(player, room_id, command.payload.loop_id))
    if command.round_id != round_id:
        raise conflict("Этот раунд уже не активен")
    if isinstance(command, RiffCommand):
        _, saved = services.riff.save(
            player, command.round_id, command.payload.timbre, notes_in(command.payload.notes)
        )
        return own_riff_out(saved)
    services.vote.cast(player, command.round_id, command.payload.riff_id)
    return VoteOut(riff_id=command.payload.riff_id)


async def handle_message(
    socket: WebSocket, text: str, services: Services, token: str, room_id: UUID, events: GameEvents
) -> None:
    request_id = None
    try:
        data = json.loads(text)
        if isinstance(data, dict) and type(data.get("request_id")) is int:
            request_id = data["request_id"]
        command = _command.validate_python(data)
        result = await run_in_threadpool(execute_command, services, token, room_id, command)
    except (ValueError, RecursionError):
        status, detail = 422, "Некорректная команда игры"
    except AppError as error:
        status, detail = error.status, error.message
    else:
        events.publish(room_id)
        await socket.send_json(
            {
                "type": "ack",
                "request_id": command.request_id,
                "data": result.model_dump(mode="json"),
            }
        )
        return
    await socket.send_json(
        {"type": "error", "request_id": request_id, "status": status, "detail": detail}
    )


@router.websocket("/rooms/{room_id}/live")
async def game_socket(
    socket: WebSocket, room_id: UUID, services: Annotated[Services, Depends(get_services)]
) -> None:
    settings = socket.app.state.settings
    scheme = "https" if socket.url.scheme == "wss" else "http"
    allowed = {*settings.cors_origins, f"{scheme}://{socket.url.netloc}"}
    token = socket.cookies.get(settings.auth_cookie_name)
    if not token or socket.headers.get("origin") not in allowed:
        await socket.close(code=1008)
        return

    events: GameEvents = socket.app.state.game_events
    with events.subscribe(room_id) as changed:
        try:
            state = await run_in_threadpool(live_state, services, token, room_id)
        except AppError:
            await socket.close(code=1008)
            return
        await socket.accept()
        receive = asyncio.create_task(socket.receive())
        update = asyncio.create_task(changed.wait())
        loop = asyncio.get_running_loop()
        try:
            while True:
                round_id, stage, delay = state
                deadline = None if delay is None else loop.time() + delay
                await socket.send_json(
                    {
                        "type": "changed",
                        "round_id": str(round_id) if round_id else None,
                        "stage": stage,
                    }
                )
                while True:
                    remaining = None if deadline is None else max(0, deadline - loop.time())
                    done, _ = await asyncio.wait(
                        (receive, update), timeout=remaining, return_when=asyncio.FIRST_COMPLETED
                    )
                    if receive in done:
                        message = receive.result()
                        if message["type"] == "websocket.disconnect":
                            return
                        text = message.get("text")
                        if text is None or len(text) > 128_000:
                            await socket.close(code=1009 if text is not None else 1003)
                            return
                        await handle_message(socket, text, services, token, room_id, events)
                        receive = asyncio.create_task(socket.receive())
                    room_changed = update in done
                    if room_changed:
                        changed.clear()
                        update = asyncio.create_task(changed.wait())
                    deadline_reached = deadline is not None and deadline <= loop.time()
                    if room_changed or not done or deadline_reached:
                        state = await run_in_threadpool(live_state, services, token, room_id)
                        break
        except AppError as error:
            await socket.close(code=1011 if error.status >= 500 else 1008)
        except (WebSocketDisconnect, OSError):
            pass
        finally:
            receive.cancel()
            update.cancel()
            await asyncio.gather(receive, update, return_exceptions=True)
