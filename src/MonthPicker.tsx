import { useId, useLayoutEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import './monthPicker.css'

type Props = {
  label: string
  value: string
  allowPresent: boolean
  full: boolean
  change: (value: string) => void
}

function format(year: number, month: number) {
  return year + '.' + String(month).padStart(2, '0')
}

export function MonthPicker({ label, value, allowPresent, full, change }: Props) {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  // Older and imported dates may use a different separator. Keep their exact text until selection.
  const date = value.trim().match(/^(\d{4})(?:\s*[年./-]\s*(1[0-2]|0?[1-9])(?!\d))?/)
  const now = new Date()
  const currentYear = now.getFullYear()
  const currentMonth = now.getMonth() + 1
  const initialYear = Number(date?.[1]) || currentYear
  const [year, setYear] = useState(initialYear)
  const [open, setOpen] = useState(false)
  const firstYear = Math.min(1900, initialYear)
  const lastYear = Math.max(currentYear + 30, initialYear)

  useLayoutEffect(() => {
    if (!open) return
    const anchor = trigger.current!
    const popup = panel.current!
    // The native popover sits above scrolling panes and nested modal dialogs.
    function position() {
      const rect = anchor.getBoundingClientRect()
      const margin = 8
      const left = Math.min(rect.left, window.innerWidth - popup.offsetWidth - margin)
      const bottom = window.innerHeight - popup.offsetHeight - margin
      const top =
        rect.bottom + margin <= bottom ? rect.bottom + margin : rect.top - popup.offsetHeight - margin
      popup.style.left = Math.max(margin, left) + 'px'
      popup.style.top = Math.max(margin, Math.min(top, bottom)) + 'px'
    }
    position()
    const focus =
      popup.querySelector<HTMLButtonElement>('[aria-pressed=true]') ??
      popup.querySelector<HTMLButtonElement>('[aria-current=date]') ??
      popup.querySelector('select')
    focus?.focus({ preventScroll: true })
    window.addEventListener('resize', position)
    window.addEventListener('scroll', position, true)
    return () => {
      window.removeEventListener('resize', position)
      window.removeEventListener('scroll', position, true)
    }
  }, [open])

  function choose(next: string) {
    panel.current?.hidePopover()
    trigger.current?.focus({ preventScroll: true })
    if (next !== value) change(next)
  }

  return (
    <div className={'field month-field' + (full ? ' full' : '')}>
      <label htmlFor={id}>{label}</label>
      <button
        type="button"
        ref={trigger}
        className="month-trigger"
        id={id}
        aria-label={label}
        aria-describedby={id + '-value'}
        aria-haspopup="dialog"
        popoverTarget={id + '-picker'}
      >
        <span id={id + '-value'} className={value ? '' : 'month-placeholder'}>
          {value || '选择年月'}
        </span>
        <CalendarDays size={17} />
      </button>
      <div
        ref={panel}
        id={id + '-picker'}
        className="month-popup"
        role="dialog"
        aria-label={label + '选择器'}
        popover="auto"
        onToggle={(e) => {
          const visible = e.currentTarget.matches(':popover-open')
          if (visible) setYear(initialYear)
          setOpen(visible)
        }}
      >
        {open && (
          <>
            <div className="month-year">
              <button
                type="button"
                aria-label="上一年"
                disabled={year <= firstYear}
                onClick={() => setYear(year - 1)}
              >
                <ChevronLeft size={17} />
              </button>
              <select aria-label="选择年份" value={year} onChange={(e) => setYear(Number(e.target.value))}>
                {Array.from({ length: lastYear - firstYear + 1 }, (_, i) => lastYear - i).map((y) => (
                  <option key={y} value={y}>
                    {y} 年
                  </option>
                ))}
              </select>
              <button
                type="button"
                aria-label="下一年"
                disabled={year >= lastYear}
                onClick={() => setYear(year + 1)}
              >
                <ChevronRight size={17} />
              </button>
            </div>
            <div className="month-options">
              {Array.from({ length: 12 }, (_, i) => i + 1).map((month) => {
                const selected = Number(date?.[1]) === year && Number(date?.[2]) === month
                return (
                  <button
                    key={month}
                    type="button"
                    aria-pressed={selected}
                    aria-current={year === currentYear && month === currentMonth ? 'date' : undefined}
                    onKeyDown={(e) => {
                      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[e.key]
                      if (!step) return
                      e.preventDefault()
                      const index = (month - 1 + step + 12) % 12
                      const cell = e.currentTarget.parentElement!.children[index] as HTMLButtonElement
                      cell.focus()
                    }}
                    onClick={() => choose(format(year, month))}
                  >
                    {month}月
                  </button>
                )
              })}
            </div>
            <div className="month-shortcuts">
              <button type="button" disabled={!value} onClick={() => choose('')}>
                清空
              </button>
              <button type="button" onClick={() => choose(format(currentYear, currentMonth))}>
                本月
              </button>
              {allowPresent && (
                <button type="button" aria-pressed={value === '至今'} onClick={() => choose('至今')}>
                  至今
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  )
}
