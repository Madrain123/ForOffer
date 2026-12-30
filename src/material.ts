import {
  basicFields,
  copyEntryData,
  detailText,
  entry,
  filled,
  kinds,
  modules,
  uid,
  type Info,
  type Kind,
  type Resume,
} from './model.ts'
import { validEntry, validPhoto } from './storage.ts'

export type MaterialKind = 'photo' | 'basic' | Kind
export const materialKinds: MaterialKind[] = ['photo', 'basic', ...kinds]
export type Material = {
  id: string
  kind: MaterialKind
  title: string
  data: Record<string, string>
}
export type SavedMaterial = Material & { revision: number; edited: number }

export function kindName(kind: MaterialKind) {
  return kind === 'photo' ? '照片' : kind === 'basic' ? '基本信息' : modules[kind].name
}

export function newMaterial(kind: MaterialKind, data: Material['data'] = {}): Material {
  return { id: uid(), kind, title: '', data: copyEntryData(data) }
}

export function materialName({ kind, title, data }: Material) {
  const text =
    title.trim() ||
    data.project ||
    data.company ||
    data.school ||
    data.name ||
    data.job ||
    data.role ||
    data.detail ||
    kindName(kind)
  return text.split('\n')[0].slice(0, 80)
}

export function validMaterial(item: Material) {
  if (
    !item ||
    typeof item.id !== 'string' ||
    !/^[\w-]{1,80}$/.test(item.id) ||
    !materialKinds.includes(item.kind) ||
    typeof item.title !== 'string' ||
    item.title.length > 80
  )
    return false
  const { data, kind } = item
  if (
    !data ||
    typeof data !== 'object' ||
    Array.isArray(data) ||
    !Object.values(data).every((v) => typeof v === 'string') ||
    !Object.values(data).some((v) => v.trim())
  )
    return false
  if (kind === 'photo')
    return Object.keys(data).length === 1 && typeof data.photo === 'string' && validPhoto(data.photo)
  if (kind === 'basic')
    return Object.entries(data).every(
      ([k, v]) => Object.hasOwn(basicFields, k) && v.length <= (k === 'name' ? 48 : 120),
    )
  return validEntry(kind, data)
}

export function isTextOnly(kind: MaterialKind) {
  return kind === 'summary' || kind === 'skills'
}

export function basicData(info: Info) {
  const { photo, ...data } = info
  return data
}

// Import keys identify rows in a particular resume revision, not library IDs.
export type ResumeMaterial = Material & { hidden: boolean }

export function resumeMaterials(doc: Resume): ResumeMaterial[] {
  const rows: ResumeMaterial[] = []
  if (doc.info.photo) {
    const name = doc.info.name.trim() || doc.title.trim()
    rows.push({
      id: 'photo',
      kind: 'photo',
      title: name.slice(0, 72) + ' · 照片',
      data: { photo: doc.info.photo },
      hidden: false,
    })
  }
  const data = basicData(doc.info)
  if (Object.values(data).some((v) => v.trim()))
    rows.push({ id: 'basic', kind: 'basic', title: '', data, hidden: false })
  for (const section of doc.sections) {
    for (const item of section.items) {
      if (!filled(item)) continue
      rows.push({
        id: section.kind + ':' + item.id,
        kind: section.kind,
        title: '',
        data: copyEntryData(item.data),
        hidden: !section.visible,
      })
    }
  }
  return rows
}

// Compare the actual contents, independent of the custom library title, field
// insertion order and whether an optional blank field was serialized.
function comparisonText(key: string, text: string) {
  return (key === 'detail' ? detailText(text) : text).replace(/\r\n?/g, '\n').trim()
}

export function materialKey({ kind, data }: Pick<Material, 'kind' | 'data'>) {
  if (kind === 'photo') return 'photo:' + data.photo
  const values = Object.keys(data)
    .sort()
    .map((key) => [key, comparisonText(key, data[key])])
    .filter(([, value]) => value !== '')
  return JSON.stringify([kind, values])
}

export function checkDuplicates(rows: ResumeMaterial[], existing: Material[]) {
  const library = new Set(existing.map(materialKey))
  const seen = new Set<string>()
  return rows.map((item) => {
    const key = materialKey(item)
    const duplicate = library.has(key) ? '资料库已有' : seen.has(key) ? '简历内重复' : ''
    seen.add(key)
    return { item, duplicate }
  })
}

export type MaterialBatch = { resumeId: string; revision: number; keys: string[] }
export type BatchResult = { imported: number; skipped: number }

function mergeBasic(info: Info, data: Material['data'], replace: boolean) {
  const next = { ...info }
  for (const key of Object.keys(basicFields) as (keyof typeof basicFields)[]) {
    if (data[key]?.trim() && (replace || !info[key].trim())) next[key] = data[key]
  }
  return next
}

export function alreadyIncluded(doc: Resume, { kind, data }: Material) {
  if (kind === 'photo') return doc.info.photo === data.photo
  if (kind === 'basic')
    return Object.entries(data).every(([k, v]) => !v.trim() || doc.info[k as keyof Info] === v)
  const section = doc.sections.find((s) => s.kind === kind)
  if (isTextOnly(kind)) {
    const block = (text = '') => '\n' + comparisonText('detail', text) + '\n'
    return section?.items.some((it) => block(it.data.detail).includes(block(data.detail)))
  }
  const key = materialKey({ kind, data })
  return section?.items.some((it) => materialKey({ kind, data: it.data }) === key)
}

// Copy values only. No resume entry refers back to the library row or shares its ID.
export function importMaterials(doc: Resume, kind: MaterialKind, selected: Material[], replace = false) {
  let next = doc
  let count = 0
  let firstId = ''
  for (const item of selected) {
    if (kind !== item.kind || alreadyIncluded(next, item)) continue
    const data = item.data
    if (kind === 'photo' || kind === 'basic') {
      const info =
        kind === 'photo' ? { ...doc.info, photo: data.photo } : mergeBasic(doc.info, data, replace)
      if (Object.keys(info).some((k) => info[k as keyof Info] !== doc.info[k as keyof Info])) {
        next = { ...next, info }
        count++
      }
      break
    }
    const target = next.sections.find((s) => s.kind === kind && s.visible)
    if (!target) continue
    const items = [...target.items]
    const empty = items.findIndex((it) => !filled(it))
    const value = entry(data)
    if (empty !== -1) items[empty] = value
    else if (isTextOnly(kind)) {
      const last = items[items.length - 1]
      items[items.length - 1] = { ...last, data: { detail: last.data.detail + '\n' + value.data.detail } }
      value.id = last.id
    } else items.push(value)
    if (!firstId) firstId = value.id
    next = { ...next, sections: next.sections.map((s) => (s === target ? { ...target, items } : s)) }
    count++
  }
  return { doc: next, count, firstId }
}
