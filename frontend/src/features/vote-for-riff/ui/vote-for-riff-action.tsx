import { Button, Icon } from '@shared/ui'
import styles from './vote-for-riff-action.module.scss'

type VoteForRiffActionProps = { state: 'available' | 'confirmed' | 'locked' | 'own'; onVote: () => void; disabled?: boolean; pending?: boolean }

export function VoteForRiffAction({ state, onVote, disabled, pending }: VoteForRiffActionProps) {
  if (state === 'own') return null
  if (state === 'confirmed') return <span className={styles.confirmed}><Icon name="check" /> Голос подтверждён</span>
  return <Button variant="secondary" fullWidth disabled={disabled || state === 'locked'} pending={pending} onClick={onVote}>{state === 'locked' ? 'Голос уже отдан' : 'Выбрать рифф'}</Button>
}
