from datetime import datetime
from uuid import UUID, uuid4

from app.domain.errors import conflict, forbidden, not_found
from app.domain.models import Player, Round, Vote
from app.domain.store import Store, Tx
from app.services.access import require_round_member
from app.services.clock import Clock
from app.services.rules import stage_at


class VoteService:
    def __init__(self, store: Store, clock: Clock) -> None:
        self._store = store
        self._clock = clock

    def cast(self, player: Player, round_id: UUID, riff_id: UUID) -> UUID:
        with self._store.transaction() as tx:
            item = require_round_member(tx, round_id, player.id)
            now = self._clock.now()
            if stage_at(item, now) != "voting":
                raise conflict("Сейчас нельзя голосовать")
            riff = tx.get_riff(riff_id)
            if riff is None or riff.round_id != item.id:
                raise not_found("Рифф не найден")
            if riff.author_id == player.id:
                raise forbidden("Нельзя голосовать за свой рифф")
            if tx.vote_by_voter(item.id, player.id) is not None:
                raise conflict("Вы уже проголосовали")
            tx.add_vote(
                Vote(
                    id=uuid4(),
                    round_id=item.id,
                    voter_id=player.id,
                    riff_id=riff.id,
                    created_at=now,
                )
            )
            finish_voting_if_complete(tx, item, now)
        return item.room_id


def finish_voting_if_complete(tx: Tx, item: Round, now: datetime) -> None:
    if stage_at(item, now) != "voting":
        return
    voters = {vote.voter_id for vote in tx.list_votes(item.id)}
    if not voters:
        return
    authors = {riff.author_id for riff in tx.list_riffs(item.id)}
    eligible = {
        member.player_id
        for member in tx.list_members(item.room_id)
        if authors - {member.player_id}
    }
    if eligible <= voters:
        tx.end_voting(item.id, now)
