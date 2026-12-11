import { describe, expect, test } from 'vitest'
import { splitOnGaps } from '@/components/chart/series/gaps'

describe('splitOnGaps', () => {
  const bars = [1, 2, 3, 6, 7, 9].map(time => ({ time }))
  const times = (range: { from: number; to: number } | null) =>
    splitOnGaps({ bars, visibleRange: range }).map(run => run.map(b => b.time))

  test('never bridges a missing time point', () => {
    expect(times({ from: 0, to: 6 })).toEqual([[1, 2, 3], [6, 7], [9]])
  })

  test('only the visible bars (the others have no coordinate)', () => {
    expect(times({ from: 1, to: 4 })).toEqual([[2, 3], [6]])
    expect(times(null)).toEqual([])
  })
})
