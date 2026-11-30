import { useEffect, useEffectEvent, useState } from 'react'
import { ApiError, getBrowserApiUrl } from './client'

type Command =
  | { type: 'start_round'; payload: { loop_id?: string } }
  | { type: 'save_riff' | 'cast_vote'; round_id: string; payload: unknown }

export type GameChange = {
  type: 'changed'
  round_id: string | null
  stage: 'lobby' | 'composing' | 'voting' | 'results'
}

type Reply = { type: 'ack'; request_id: number; data: unknown }
  | { type: 'error'; request_id: number; status: number; detail: string }

type Connection = {
  socket: WebSocket
  nextId: number
  pending: Map<number, (reply: Reply | Error) => void>
}

type Listener = (event: GameChange | undefined) => void
type Channel = {
  roomId: string
  playerId: string
  ready: () => Connection | undefined
  subscribe: (listener: Listener) => () => void
  dispose: () => void
}

const channels = new Map<string, Channel>()
const lostConnection = () => new ApiError(0, 'Связь прервалась. Проверь, успело ли сохраниться действие.')

export function sendGameCommand<T>(roomId: string, command: Command, signal?: AbortSignal): Promise<T> | undefined {
  const connection = channels.get(roomId)?.ready()
  if (!connection) return
  if (signal?.aborted) return Promise.reject(signal.reason)
  const { socket, pending } = connection
  const requestId = ++connection.nextId
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => {
      finish(lostConnection())
      socket.close()
    }, 10_000)
    const abort = () => finish(new DOMException('Aborted', 'AbortError'))
    function finish(reply: Reply | Error) {
      clearTimeout(timeout)
      signal?.removeEventListener('abort', abort)
      pending.delete(requestId)
      if (reply instanceof Error) reject(reply)
      else if (reply.type === 'error') reject(new ApiError(reply.status, reply.detail))
      else resolve(reply.data as T)
    }
    pending.set(requestId, finish)
    signal?.addEventListener('abort', abort, { once: true })
    try {
      socket.send(JSON.stringify({ ...command, request_id: requestId }))
    } catch {
      finish(lostConnection())
      socket.close()
    }
  })
}

function createChannel(roomId: string, playerId: string): Channel {
  const url = new URL(getBrowserApiUrl(), window.location.origin)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.pathname = `${url.pathname.replace(/\/$/, '')}/rooms/${encodeURIComponent(roomId)}/live`
  const listeners = new Set<Listener>()
  let current: Connection | undefined
  let lastChange: GameChange | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let release: ReturnType<typeof setTimeout> | undefined
  let delay = 1000
  let closed = false

  function disconnect() {
    const connection = current
    current = undefined
    lastChange = undefined
    if (!connection) return
    for (const finish of connection.pending.values()) finish(lostConnection())
    connection.socket.close()
  }

  function reconnect() {
    retry = setTimeout(connect, delay)
    delay = Math.min(delay * 2, 15_000)
  }

  function connect() {
    retry = undefined
    const socket = new WebSocket(url)
    const connection: Connection = { socket, nextId: 0, pending: new Map() }
    current = connection
    socket.onmessage = ({ data }: MessageEvent<string>) => {
      if (current !== connection) return
      const message = JSON.parse(data) as GameChange | Reply
      if (message.type === 'changed') {
        delay = 1000
        lastChange = message
        for (const listener of listeners) listener(message)
      } else if (message.type === 'ack' || message.type === 'error') {
        connection.pending.get(message.request_id)?.(message)
      }
    }
    socket.onclose = ({ code }) => {
      if (current !== connection) return
      disconnect()
      for (const listener of listeners) listener(undefined)
      closed = code === 1008
      if (!closed) reconnect()
    }
  }

  const channel: Channel = {
    roomId,
    playerId,
    ready: () => listeners.size && lastChange && current?.socket.readyState === WebSocket.OPEN
      ? current : undefined,
    subscribe(listener) {
      clearTimeout(release)
      listeners.add(listener)
      if (lastChange) listener(lastChange)
      if (!current && !retry && !closed) connect()
      return () => {
        listeners.delete(listener)
        if (listeners.size || channels.get(roomId) !== channel) return
        // Preserve the connection while the router swaps screens for the same room.
        release = setTimeout(() => {
          channels.delete(roomId)
          channel.dispose()
        }, 2000)
      }
    },
    dispose() {
      clearTimeout(release)
      clearTimeout(retry)
      listeners.clear()
      disconnect()
    },
  }
  return channel
}

export function useGameSocket(
  roomId: string | undefined, playerId: string | undefined, onChange: (event: GameChange) => void,
) {
  const [active, setActive] = useState<Channel>()
  const handleChange = useEffectEvent(onChange)

  useEffect(() => {
    if (!roomId || !playerId) return
    let channel = channels.get(roomId)
    if (channel?.playerId !== playerId) {
      channel?.dispose()
      channel = createChannel(roomId, playerId)
      channels.set(roomId, channel)
    }
    return channel.subscribe(event => {
      setActive(event ? channel : undefined)
      if (event) handleChange(event)
    })
  }, [roomId, playerId])

  return !!active && active.roomId === roomId && active.playerId === playerId && !!active.ready()
}
