import styles from './icon.module.scss'

const shapes = {
  check: <path d="m5 12 4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />,
  play: <path d="M7 5.5a1 1 0 0 1 1.5-.86l11 6.5a1 1 0 0 1 0 1.72l-11 6.5A1 1 0 0 1 7 18.5Z" />,
  pause: <><rect x="6" y="4" width="4" height="16" rx="1" /><rect x="14" y="4" width="4" height="16" rx="1" /></>,
  stop: <rect x="5" y="5" width="14" height="14" rx="2" />,
}

export function Icon({ name, size = 18 }: { name: keyof typeof shapes; size?: number }) {
  return <svg className={styles.icon} width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
    {shapes[name]}
  </svg>
}
