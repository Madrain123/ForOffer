import { materialName, type Material } from './material'
import { basicFields, fieldsOf } from './model'
import { moduleIcons } from './moduleIcons'

export function MaterialSummary({ item, full = false }: { item: Material; full?: boolean }) {
  const { kind, data } = item
  const name = materialName(item)
  const Icon = moduleIcons[kind]
  const keys = kind === 'photo' ? [] : Object.keys(kind === 'basic' ? basicFields : fieldsOf(kind))
  const meta = keys
    .filter((k) => !['detail', 'start', 'end'].includes(k))
    .map((k) => data[k])
    .filter((v) => v && v !== name)
  const dates = [data.start, data.end].filter(Boolean).join(' – ')
  if (dates) meta.push(dates)
  return (
    <>
      {kind === 'photo' ? (
        <img className="material-photo" src={data.photo} alt="" />
      ) : (
        <span className={'material-icon category-' + kind}>
          <Icon size={21} />
        </span>
      )}
      <span className={'material-copy' + (full ? ' full-copy' : '')}>
        <strong>{name}</strong>
        {meta.length > 0 && <span>{meta.join(' · ')}</span>}
        {data.detail && data.detail !== name && <span className="material-detail">{data.detail}</span>}
      </span>
    </>
  )
}
