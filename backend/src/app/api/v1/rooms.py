from typing import Annotated
from uuid import UUID

from anyio.from_thread import run_sync
from fastapi import APIRouter, Depends, Query

from app.api.dependencies import Services, get_current_player, get_services
from app.api.game_events import GameEvents, get_game_events
from app.domain.models import Player
from app.schemas.room import CreateRoomIn, JoinIn, RoomOut, StartRoundIn, room_out
from app.schemas.round import RoundOut, round_out

router = APIRouter(prefix="/rooms", tags=["rooms"])


@router.get("", response_model=list[RoomOut])
def list_public_rooms(
    services: Annotated[Services, Depends(get_services)],
    limit: Annotated[int, Query(ge=1, le=100)] = 100,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[RoomOut]:
    return [room_out(item) for item in services.room.list_public(limit=limit, offset=offset)]


@router.post("", response_model=RoomOut, status_code=201)
def create_room(
    player: Annotated[Player, Depends(get_current_player)],
    services: Annotated[Services, Depends(get_services)],
    payload: CreateRoomIn | None = None,
) -> RoomOut:
    if payload is None:
        return room_out(services.room.create(player))
    return room_out(
        services.room.create(
            player,
            payload.name,
            payload.visibility,
            payload.capacity,
            payload.bars,
            payload.style,
        )
    )


@router.post("/join", response_model=RoomOut)
def join_room(
    payload: JoinIn,
    player: Annotated[Player, Depends(get_current_player)],
    services: Annotated[Services, Depends(get_services)],
    events: Annotated[GameEvents, Depends(get_game_events)],
) -> RoomOut:
    room = services.room.join(player, payload.code)
    run_sync(events.publish, room.id)
    return room_out(room)


@router.get("/current", response_model=RoomOut | None)
def current_room(
    player: Annotated[Player, Depends(get_current_player)],
    services: Annotated[Services, Depends(get_services)],
) -> RoomOut | None:
    room = services.room.current(player)
    return room_out(room) if room is not None else None


@router.get("/{room_id}", response_model=RoomOut)
def get_room(
    room_id: UUID,
    player: Annotated[Player, Depends(get_current_player)],
    services: Annotated[Services, Depends(get_services)],
) -> RoomOut:
    return room_out(services.room.get(player, room_id))


@router.delete("/{room_id}/membership", status_code=204)
def leave_room(
    room_id: UUID,
    player: Annotated[Player, Depends(get_current_player)],
    services: Annotated[Services, Depends(get_services)],
    events: Annotated[GameEvents, Depends(get_game_events)],
) -> None:
    services.room.leave(player, room_id)
    run_sync(events.publish, room_id)


@router.post("/{room_id}/rounds", response_model=RoundOut, status_code=201)
def start_round(
    room_id: UUID,
    player: Annotated[Player, Depends(get_current_player)],
    services: Annotated[Services, Depends(get_services)],
    events: Annotated[GameEvents, Depends(get_game_events)],
    payload: StartRoundIn | None = None,
) -> RoundOut:
    loop_id = None if payload is None else payload.loop_id
    item = services.round.start(player, room_id, loop_id)
    run_sync(events.publish, room_id)
    return round_out(item)
