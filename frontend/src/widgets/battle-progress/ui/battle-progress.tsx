import { Icon } from '@shared/ui'
import styles from './battle-progress.module.scss'

const stages = ['Комната', 'Создание риффа', 'Голосование', 'Результат'] as const

export function BattleProgress({ stage }: { stage: 1 | 2 | 3 | 4 }) {
  return <ol className={styles.progress} aria-label="Этапы баттла" role="list">
    {stages.map((label, index) => {
      const number = index + 1
      const completed = number < stage

      return <li className={completed ? styles.completed : undefined} key={label} aria-current={number === stage ? 'step' : undefined}>
        <span className={styles.marker} aria-hidden="true">{completed ? <Icon name="check" size={16} /> : number}</span>
        <span>{label}{completed && <span className={styles.stageStatus}> — завершён</span>}</span>
      </li>
    })}
  </ol>
}
