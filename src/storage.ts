import {
  basicFields,
  detailText,
  fieldsOf,
  fontOptions,
  kinds,
  templateKeys,
  type Kind,
  type Resume,
} from './model.ts'

export const prefix = 'foroffer:v1:resume:'
const initialized = 'foroffer:v1:initialized'
const format = 'foroffer/resume/1'

function requireValid(value: unknown): asserts value {
  if (!value) throw Error('简历数据不完整或格式不正确')
}
function range(value: number, min: number, max: number) {
  return Number.isFinite(value) && value >= min && value <= max
}

export function validPhoto(value: string) {
  return (
    ['/xia.svg', '/tong.svg'].includes(value) ||
    /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)
  )
}

export function validEntry(kind: Kind, data: Record<string, string>) {
  const fields = fieldsOf(kind)
  return (
    data &&
    typeof data === 'object' &&
    !Array.isArray(data) &&
    Object.entries(data).every(
      ([k, v]) =>
        Object.hasOwn(fields, k) &&
        typeof v === 'string' &&
        (k === 'detail' || v.length <= (k === 'start' || k === 'end' ? 24 : 180)),
    )
  )
}

// Keep imported records within the editor's schema. Only local photos are allowed.
export function checkResume(doc: Resume): Resume {
  requireValid(
    doc && typeof doc.id === 'string' && doc.id && typeof doc.title === 'string' && doc.title.trim(),
  )
  requireValid(typeof doc.starred === 'boolean' && range(doc.edited, 0, 8640000000000000))
  const { layout: l, info, sections } = doc
  const allowed = [...Object.keys(basicFields), 'photo']
  requireValid(
    info &&
      Object.keys(info).length === allowed.length &&
      allowed.every((k) => {
        const field = info[k as keyof typeof info]
        return typeof field === 'string' && (k === 'photo' || field.length <= (k === 'name' ? 48 : 120))
      }),
  )
  requireValid(!info.photo || validPhoto(info.photo))
  requireValid(
    l &&
      templateKeys.includes(l.template) &&
      /^#[\da-f]{6}$/i.test(l.color) &&
      typeof l.font === 'string' &&
      Object.hasOwn(fontOptions, l.font) &&
      (l.autoFit === undefined || typeof l.autoFit === 'boolean') &&
      (l.headingScale === undefined || range(l.headingScale, 1.05, 1.6)) &&
      range(l.size, 12, 19) &&
      range(l.margin, 24, 80) &&
      range(l.spacing, 1.2, 2.2) &&
      range(l.gap, 8, 40),
  )
  requireValid(Array.isArray(sections) && new Set(sections.map((s) => s.kind)).size === sections.length)
  for (const s of sections) {
    requireValid(
      kinds.includes(s.kind) &&
        typeof s.visible === 'boolean' &&
        Array.isArray(s.items) &&
        s.items.length > 0 &&
        new Set(s.items.map((t) => t.id)).size === s.items.length,
    )
    for (const item of s.items) {
      requireValid(typeof item.id === 'string' && validEntry(s.kind, item.data))
    }
  }
  return doc
}

// Older resumes, version snapshots and library items share the same detail field.
// Normalize only the working copy, keeping the original records intact.
function plainDetail(key: string, value: unknown) {
  return key === 'detail' && typeof value === 'string' ? detailText(value) : value
}

export function parseStoredData(raw: string) {
  return JSON.parse(raw, plainDetail)
}

export function backup(doc: Resume) {
  return JSON.stringify({ format, doc }, plainDetail, 2)
}

export function restore(raw: string): Resume {
  const value = parseStoredData(raw)
  requireValid(value?.format === format)
  return checkResume(value.doc)
}

export interface LegacyLibrary {
  initialized: boolean
  records: { key: string; value: string }[]
}

// Read only the old app's keys. Never clear, overwrite or re-seed browser data.
export function readLegacy(storage: Storage): LegacyLibrary {
  const records: LegacyLibrary['records'] = []
  for (const key of Object.keys(storage).filter((k) => k.startsWith(prefix))) {
    const value = storage.getItem(key)
    if (value !== null) records.push({ key, value })
  }
  return { initialized: storage.getItem(initialized) !== null, records }
}

export function download(doc: Resume) {
  const url = URL.createObjectURL(new Blob([backup(doc)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = doc.title.replace(/[\\/:*?"<>|]/g, '_') + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
