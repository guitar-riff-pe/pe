import { useEffect } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { currentRoomOptions, roomKey } from '@entities/rooms'
import { roundKey, roundOptions, roundPath, type RoundData } from '@entities/rounds'
import { useSession } from '@entities/sessions'
import { useGameSocket } from '@shared/api'

export function useRoundSession(roundId: string | undefined, stage: RoundData['stage']) {
  const session = useSession()
  const navigate = useNavigate()
  const queries = useQueryClient()
  const current = useQuery({ ...currentRoomOptions, enabled: !roundId && !!session.data })
  const id = roundId ?? current.data?.current_round_id ?? undefined
  const key = roundKey(id ?? '')
  const roomId = queries.getQueryData<RoundData>(key)?.room_id ?? current.data?.id
  const connected = useGameSocket(roomId, session.data?.id, () => {
    if (id) void queries.invalidateQueries({ queryKey: key })
    if (stage === 'results' && roomId) void queries.invalidateQueries({ queryKey: roomKey(roomId) })
  })
  const query = useQuery({ ...roundOptions(id ?? '', connected), enabled: !!id && !!session.data })
  const round = query.data
  useEffect(() => {
    if (!round) return
    if (round.stage !== stage || !roundId) {
      void navigate({ to: roundPath(round.stage), search: { roundId: round.id }, replace: true })
    }
  }, [round, roundId, stage, navigate])
  return {
    ...query, round: round?.stage === stage ? round : undefined, session, connected,
    loading: session.isPending || (!!session.data && (!roundId && current.isPending || !!id && query.isPending)),
    error: query.error ?? current.error ?? session.error,
    retry: () => { void session.refetch(); if (id) void query.refetch(); else void current.refetch() },
  }
}
