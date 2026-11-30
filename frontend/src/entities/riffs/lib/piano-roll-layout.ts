import { getNoteName } from '../model/riff-note'

export const KEYBOARD_WIDTH = 64
export const GRID_X = KEYBOARD_WIDTH + 8
export const RULER_HEIGHT = 32
export const STEPS_PER_BAR = 16

export type SelectionRectangle = { x: number; y: number; width: number; height: number }

export function getPianoRollRows(lowestPitch: number, highestPitch: number) {
  return Array.from({ length: highestPitch - lowestPitch + 1 }, (_, index) => {
    const pitch = highestPitch - index
    const pitchClass = pitch % 12
    const variant = pitchClass === 0 ? 'octave'
      : [1, 3, 6, 8, 10].includes(pitchClass) ? 'accidental' : 'natural'
    return { pitch, label: getNoteName(pitch), variant } as const
  })
}
