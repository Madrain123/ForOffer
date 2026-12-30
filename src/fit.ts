import { presets, type Metrics } from './model.ts'

// Start with readable type, then open the spacing before increasing the font
// again. The same values drive the A4 preview and print layout.
const stops: Metrics[] = [
  { size: 12, spacing: 1.2, gap: 8, margin: 24 },
  presets.紧凑,
  { size: 15, spacing: 1.5, gap: 16, margin: 36 },
  presets.标准,
  presets.舒展,
]

function candidate(step: number): Metrics {
  const a = stops[Math.floor(step / 10)]
  const b = stops[Math.ceil(step / 10)]
  const lerp = (key: keyof Metrics, unit: number) =>
    Math.round((a[key] + ((b[key] - a[key]) * (step % 10)) / 10) * unit) / unit
  return {
    size: lerp('size', 2),
    spacing: lerp('spacing', 20),
    gap: lerp('gap', 1),
    margin: lerp('margin', 1),
  }
}

export function fitOnePage(fits: (metrics: Metrics) => boolean): Metrics | undefined {
  if (!fits(stops[0])) return undefined
  let low = 0,
    high = (stops.length - 1) * 10
  while (low < high) {
    const mid = Math.ceil((low + high) / 2)
    if (fits(candidate(mid))) low = mid
    else high = mid - 1
  }
  return candidate(low)
}
