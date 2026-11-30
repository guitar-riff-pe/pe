import { useStartRound } from '@features/start-round'
import { useEffect, useRef } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { currentRoomOptions, leaveRoom, ParticipantRow, roomKey, roomOptions, roomsKey, toLobbyRoom, type LobbyRoom } from '@entities/rooms'
import { useSession } from '@entities/sessions'
import { roundPath } from '@entities/rounds'
import { useGameSocket } from '@shared/api'
import { Button, ErrorState, Surface } from '@shared/ui'
import { LobbySidebar } from '@widgets/lobby-sidebar'
import { BattleProgress } from '@widgets/battle-progress'
import styles from './lobby-page.module.scss'

const progressStages = { lobby: 1, composing: 2, voting: 3, results: 4 } as const

export function LobbyPage({ roomId, stay = false }: { roomId?: string; stay?: boolean }) {
  const session = useSession()
  const queries = useQueryClient()
  const navigate = useNavigate()
  const current = useQuery({ ...currentRoomOptions, enabled: !roomId && !!session.data })
  const id = roomId ?? current.data?.id
  const connected = useGameSocket(id, session.data?.id, () => {
    if (id) void queries.invalidateQueries({ queryKey: roomKey(id) })
  })
  const detail = useQuery({ ...roomOptions(id ?? '', connected), enabled: !!id && !!session.data })
  const room = detail.data
  const start = useStartRound(id)
  const lastRound = useRef<{ roomId: string; roundId: string | null } | undefined>(undefined)
  const leave = useMutation({
    mutationFn: () => leaveRoom(id!),
    onSuccess: async () => {
      await queries.cancelQueries({ queryKey: roomsKey })
      queries.removeQueries({ queryKey: roomKey(id!) })
      await queries.invalidateQueries({ queryKey: roomsKey, refetchType: 'none' })
      await navigate({ to: '/rooms' })
    },
  })
  useEffect(() => {
    if (!room || leave.isPending) return
    const previous = lastRound.current
    lastRound.current = { roomId: room.id, roundId: room.current_round_id }
    const newRound = previous?.roomId === room.id && previous.roundId !== room.current_round_id
    if (room.stage !== 'lobby' && room.current_round_id && (!stay || newRound)) {
      void navigate({ to: roundPath(room.stage), search: { roundId: room.current_round_id }, replace: true })
    } else if (!roomId) void navigate({ to: '/rooms/lobby', search: { roomId: room.id, stay }, replace: true })
  }, [room, roomId, stay, leave.isPending, navigate])

  const error = detail.error ?? current.error ?? session.error
  const loading = session.isPending || (!!session.data && ((!roomId && current.isPending) || (!!id && detail.isPending)))
  if (error && !loading) return <main className={styles.page}><ErrorState error={error} onRetry={() => {
    void session.refetch()
    if (session.data) { if (id) void detail.refetch(); else void current.refetch() }
  }} /></main>
  if (room && session.data && !error) return <LobbyPageView room={toLobbyRoom(room, session.data.id)} visibility={room.visibility}
    onStart={() => start.mutate()} starting={start.isPending} onLeave={() => leave.mutate()} leaving={leave.isPending}
    error={start.submittedAt > leave.submittedAt ? start.error?.message : leave.error?.message} stage={room.stage} roundId={room.current_round_id} />
  return <main className={styles.page}><BattleProgress stage={1} /><h1>Лобби</h1>
    <Surface>{loading ? <p role="status">Загружаем комнату…</p> : !session.data && !session.error ? <>
      <p>Войди или продолжи гостем, чтобы открыть комнату.</p>
      <Link to="/login" search={{ redirect: `/rooms/lobby${roomId ? `?roomId=${encodeURIComponent(roomId)}` : ''}` }}>Перейти ко входу →</Link>
    </>
      : <p>Ты пока не состоишь в комнате.</p>}
      <p><Link to="/rooms">К списку комнат →</Link></p>
    </Surface>
  </main>
}

export function LobbyPageView({ room, visibility = 'public', onStart, onLeave, starting, leaving, error, stage = 'lobby', roundId }: {
  room: LobbyRoom; visibility?: 'public' | 'private'; onStart?: () => void; onLeave?: () => void;
  starting?: boolean; leaving?: boolean; error?: string; stage?: 'lobby' | 'composing' | 'voting' | 'results'; roundId?: string | null
}) {
  const playersCount = room.participants.filter(participant => participant.role !== 'empty').length
  return (
      <main className={styles.page}>
        <BattleProgress stage={progressStages[stage]} />
        <header className={styles.intro}>
          <p className={styles.eyebrow}>Комната {room.code}</p>
          <h1>{room.name}</h1>
          <p>{visibility === 'private' ? 'Приватная' : 'Публичная'} комната · <span className={styles.desktopSubtitle}>пригласи друзей или дождись новых участников.</span><span className={styles.mobileSubtitle}>{playersCount} из {room.capacity} игроков</span></p>
        </header>

        <div className={styles.layout}>
          <section className={styles.participants} aria-label="Участники комнаты">
            <h2>Участники · {playersCount} / {room.capacity}</h2>
            <div className={styles.people}>
              {room.participants.map((participant) => <ParticipantRow key={participant.id} participant={participant} />)}
            </div>
          </section>
          <LobbySidebar room={room} onStart={onStart} starting={starting} error={error} stage={stage} roundId={roundId} />
        </div>
        <Button className={styles.leave} variant="ghost" pending={leaving} disabled={!onLeave || starting} onClick={onLeave}>Выйти из комнаты</Button>
      </main>
  )
}
