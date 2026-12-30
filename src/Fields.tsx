import { useLayoutEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, BookmarkPlus, Camera, Plus, Trash2 } from 'lucide-react'
import {
  basicFields,
  detailText,
  entry,
  fieldsOf,
  filled,
  modules,
  move,
  type Kind,
  type Section,
} from './model'
import { Confirmation } from './ui'
import { MonthPicker } from './MonthPicker'
import './detailPoints.css'

export function Arrows({
  name,
  index,
  total,
  shift,
}: {
  name: string
  index: number
  total: number
  shift: (to: number) => void
}) {
  return (
    <>
      <button
        type="button"
        className="icon"
        aria-label={'上移' + name}
        title="上移"
        disabled={index <= 0}
        onClick={() => shift(index - 1)}
      >
        <ArrowUp />
      </button>
      <button
        type="button"
        className="icon"
        aria-label={'下移' + name}
        title="下移"
        disabled={index >= total - 1}
        onClick={() => shift(index + 1)}
      >
        <ArrowDown />
      </button>
    </>
  )
}

async function readPhoto(file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) throw Error()
  const image = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 480 / Math.max(image.width, image.height))
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  const context = canvas.getContext('2d')!
  context.fillStyle = 'white'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  return canvas.toDataURL('image/jpeg', 0.92)
}

const placeholders = {
  name: '你的姓名',
  job: '如 产品经理',
  phone: '手机号码',
  email: '常用邮箱',
  city: '如 上海',
  experience: '如 3 年经验 / 应届生',
  website: '个人主页或作品集链接',
  extra: '如 到岗时间、个人优势等',
}
export function PhotoControl({
  photo,
  change,
  notify,
  children,
  reading,
}: {
  photo: string
  change: (photo: string, filename?: string) => void
  notify: (s: string) => void
  children?: ReactNode
  reading?: (busy: boolean) => void
}) {
  const file = useRef<HTMLInputElement>(null)
  const latest = useRef(change)
  latest.current = change
  const [busy, setBusy] = useState(false)
  async function upload(e: ChangeEvent<HTMLInputElement>) {
    const next = e.target.files?.[0]
    e.target.value = ''
    if (!next) return
    setBusy(true)
    reading?.(true)
    try {
      const data = await readPhoto(next)
      if (file.current) latest.current(data, next.name.replace(/\.[^.]*$/, ''))
    } catch {
      notify('照片读取失败，请使用 JPG、PNG 或 WebP 图片')
    } finally {
      setBusy(false)
      reading?.(false)
    }
  }
  return (
    <div className="photo-control">
      <button
        type="button"
        disabled={busy}
        className="photo-target"
        onClick={() => file.current?.click()}
        aria-label="选择证件照"
      >
        {photo ? <img src={photo} alt="简历照片" /> : <Camera />}
      </button>
      <div>
        <div className="photo-actions">
          <button type="button" disabled={busy} onClick={() => file.current?.click()}>
            {busy ? '读取中…' : photo ? '更换照片' : '上传照片'}
          </button>
          {photo && (
            <button type="button" disabled={busy} onClick={() => change('')}>
              移除
            </button>
          )}
        </div>
        <p>支持 JPG、PNG 或 WebP</p>
        {!busy && children}
      </div>
      <input ref={file} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={upload} />
    </div>
  )
}

type FieldProps = {
  data: Record<string, string>
  change: (value: Record<string, string>) => void
}

export function BasicInputs({ data, change }: FieldProps) {
  return (
    <div className="field-grid">
      {(Object.keys(basicFields) as (keyof typeof basicFields)[]).map((key) => (
        <label key={key} className={'field' + (key === 'website' || key === 'extra' ? ' full' : '')}>
          {basicFields[key]}
          <input
            value={data[key] || ''}
            placeholder={placeholders[key]}
            onChange={(e) => change({ ...data, [key]: e.target.value })}
            type={key === 'phone' ? 'tel' : key === 'email' ? 'email' : 'text'}
            maxLength={key === 'name' ? 48 : 120}
          />
        </label>
      ))}
    </div>
  )
}

function DetailPoints({
  label,
  value,
  change,
}: {
  label: string
  value: string
  change: (value: string) => void
}) {
  // Keep the existing newline-delimited format for SQLite, JSON and saved materials.
  const points = detailText(value).split(/\r\n?|\n/)
  const [deleting, setDeleting] = useState<number | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef<{ index: number; offset: number } | null>(null)
  useLayoutEffect(() => {
    const target = pendingFocus.current
    if (!target) return
    pendingFocus.current = null
    const input = list.current?.querySelectorAll('textarea')[target.index]
    if (!input) return
    input.focus({ preventScroll: true })
    input.setSelectionRange(target.offset, target.offset)
    input.scrollIntoView({ block: 'nearest' })
  }, [value])

  function commit(rows: string[], index: number, offset = 0) {
    const next = rows.join('\n')
    if (next === value) return
    pendingFocus.current = { index, offset }
    change(next)
  }
  function edit(index: number, input: HTMLTextAreaElement) {
    const next = [...points]
    const text = detailText(input.value)
    next[index] = text
    if (text === input.value && !text.includes('\n')) {
      change(next.join('\n'))
      return
    }
    // Enter or pasting multiple lines can insert rows in the middle of a list.
    const before = detailText(input.value.slice(0, input.selectionStart)).split('\n')
    commit(next, index + before.length - 1, before[before.length - 1].length)
  }
  function remove(index: number) {
    commit(
      points.filter((_, i) => i !== index),
      Math.min(index, points.length - 2),
    )
    setDeleting(null)
  }
  return (
    <div className="field full point-list" role="group" aria-label={label + '列表'} ref={list}>
      <div className="point-heading">
        <span>{label}</span>
        <button
          type="button"
          className="point-add"
          aria-label={'添加一条' + label}
          onClick={() => commit([...points, ''], points.length)}
        >
          <Plus size={15} />
          添加一条
        </button>
      </div>
      {points.map((text, i) => {
        const name = label + ' ' + (i + 1)
        return (
          <div className="point-row" key={i}>
            {points.length > 1 && (
              <div className="point-actions">
                <span>第 {i + 1} 条</span>
                <Arrows
                  name={name}
                  index={i}
                  total={points.length}
                  shift={(to) => commit(move(points, i, to), to, text.length)}
                />
                <button
                  type="button"
                  className="icon delete-item"
                  title="删除这条要点"
                  aria-label={'删除' + name}
                  onClick={() => (text.trim() ? setDeleting(i) : remove(i))}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            )}
            <textarea
              aria-label={i === 0 ? label : name}
              value={text}
              rows={2}
              placeholder={'填写' + label + '，每条一个要点'}
              onChange={(e) => edit(i, e.currentTarget)}
            />
          </div>
        )
      })}
      {deleting !== null && (
        <Confirmation
          title="删除这条要点？"
          note={'将删除「' + label + '」中的第 ' + (deleting + 1) + ' 条内容。'}
          close={() => setDeleting(null)}
          confirm={() => remove(deleting)}
        />
      )}
    </div>
  )
}

export function EntryInputs({ kind, data, change }: FieldProps & { kind: Kind }) {
  const fields = Object.entries(fieldsOf(kind))
  return (
    <div className="field-grid">
      {fields.map(([key, label]) => {
        if (key === 'detail')
          return (
            <DetailPoints
              key={key}
              label={label}
              value={data.detail || ''}
              change={(detail) => change({ ...data, detail })}
            />
          )
        if (key === 'start' || key === 'end') {
          return (
            <MonthPicker
              key={key}
              label={label}
              value={data[key] || ''}
              full={kind === 'award' || kind === 'paper'}
              allowPresent={key === 'end'}
              change={(value) => change({ ...data, [key]: value })}
            />
          )
        }
        const half = kind === 'education' ? key === 'major' || key === 'degree' : key !== 'link'
        return (
          <label className={'field' + (half ? '' : ' full')} key={key}>
            {label}
            <input
              value={data[key] || ''}
              onChange={(e) => change({ ...data, [key]: e.target.value })}
              maxLength={180}
              placeholder={'填写' + label}
            />
          </label>
        )
      })}
    </div>
  )
}

export function StoreButton({ onClick, label = '存入资料库' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" className="store-button" onClick={onClick}>
      <BookmarkPlus size={15} />
      {label}
    </button>
  )
}

export function SectionFields({
  section,
  change,
  store,
}: {
  section: Section
  change: (section: Section) => void
  store: (data: Record<string, string>) => void
}) {
  const [del, setDel] = useState<number | null>(null)
  const { items, kind } = section
  const fields = Object.entries(fieldsOf(kind))
  const name = modules[kind].name
  const textOnly = fields.length === 1
  function add() {
    const next = entry()
    change({ ...section, items: [...items, next] })
    requestAnimationFrame(() =>
      document.getElementById('row-' + next.id)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }),
    )
  }
  return (
    <>
      {items.map(({ id, data }, index) => {
        function set(data: Record<string, string>) {
          change({
            ...section,
            items: items.map((it) => (it.id === id ? { id, data } : it)),
          })
        }
        return (
          <div key={id} id={'row-' + id} className="entry">
            {!textOnly && (
              <div className="entry-tools">
                <h4>
                  {name} {index + 1}
                </h4>
                {filled(items[index]) && <StoreButton onClick={() => store(data)} />}
                <Arrows
                  index={index}
                  name={'条目 ' + (index + 1)}
                  total={items.length}
                  shift={(to) => change({ ...section, items: move(items, index, to) })}
                />
                <button
                  className="icon delete-item"
                  aria-label={'删除条目 ' + (index + 1)}
                  title="删除条目"
                  onClick={() => setDel(index)}
                >
                  <Trash2 />
                </button>
              </div>
            )}
            <EntryInputs kind={kind} data={data} change={set} />
            {textOnly && filled(items[index]) && <StoreButton onClick={() => store(data)} />}
          </div>
        )
      })}
      {!textOnly && (
        <button className="add-entry" onClick={add}>
          <Plus size={17} />
          添加{name}
        </button>
      )}
      {del !== null && (
        <Confirmation
          title="删除这条记录？"
          note={'将清除第 ' + (del + 1) + ' 条' + name + '的全部内容，删除后无法恢复。'}
          close={() => setDel(null)}
          confirm={() => {
            change({
              ...section,
              items: items.length === 1 ? [entry()] : items.filter((_, i) => del !== i),
            })
            setDel(null)
          }}
        />
      )}
    </>
  )
}
