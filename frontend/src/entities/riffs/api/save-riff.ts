import { apiRequest, sendGameCommand } from '@shared/api'
import type { RiffPayload, SavedRiff } from '../model/riff-payload'

export function saveRiff(roomId: string, roundId: string, payload: RiffPayload, signal?: AbortSignal) {
  return sendGameCommand<SavedRiff>(roomId, { type: 'save_riff', round_id: roundId, payload }, signal)
  ?? apiRequest<SavedRiff>(`/rounds/${encodeURIComponent(roundId)}/riff`, {
    method: 'PUT', signal, data: payload,
  })
}
