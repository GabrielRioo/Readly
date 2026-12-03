/** Align whitespace-normalized speech text with raw DOM plain text offsets. */

export function alignNormalizedToRaw(raw: string): { normalized: string; map: number[] } {
  const map: number[] = []
  let normalized = ''
  let index = 0

  while (index < raw.length && /\s/.test(raw[index] ?? '')) index += 1

  while (index < raw.length) {
    if (/\s/.test(raw[index] ?? '')) {
      const spaceIndex = index
      while (index < raw.length && /\s/.test(raw[index] ?? '')) index += 1
      if (index >= raw.length) break
      map.push(spaceIndex)
      normalized += ' '
      continue
    }
    map.push(index)
    normalized += raw[index] ?? ''
    index += 1
  }

  return { normalized, map }
}

export function rawSpanFromNormalized(
  map: number[],
  start: number,
  end: number,
): { start: number; length: number } | null {
  if (map.length === 0 || start < 0 || end <= start || start >= map.length) return null
  const rawStart = map[start]
  if (rawStart === undefined) return null
  const last = map[Math.min(end, map.length) - 1]
  if (last === undefined) return null
  return { start: rawStart, length: last - rawStart + 1 }
}
