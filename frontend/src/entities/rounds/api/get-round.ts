import { apiRequest, sendGameCommand } from '@shared/api'
import type { RoundData } from '../model/round'

export function getRound(roundId: string, signal?: AbortSignal) {
  return apiRequest<RoundData>(`/rounds/${encodeURIComponent(roundId)}`, { signal })
}

export function castVote(roomId: string, roundId: string, riffId: string) {
  const payload = { riff_id: riffId }
  return sendGameCommand<{ riff_id: string }>(roomId, { type: 'cast_vote', round_id: roundId, payload })
  ?? apiRequest<{ riff_id: string }>(`/rounds/${encodeURIComponent(roundId)}/votes`, {
    method: 'POST', data: payload,
  })
}
