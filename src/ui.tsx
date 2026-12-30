import { useEffect, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

export function Brand() {
  return (
    <a className="brand" href="#/" aria-label="ForOffer 我的简历">
      <img src="/mark.svg" width="37" height="37" alt="" />
      ForOffer
    </a>
  )
}

export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = ref.current!
    el.showModal()
    el.querySelector<HTMLInputElement>('input[type=text]')?.select()
    return () => el.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={'overlay' + (wide ? ' wide' : '')}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <div className="dialog-inner">
        <div className="modal-title">
          <h2>{title}</h2>
          <button type="button" aria-label="关闭" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function Confirmation({
  title,
  note,
  confirm,
  close,
}: {
  title: string
  note: string
  confirm: () => void
  close: () => void
}) {
  return (
    <Modal title={title} close={close}>
      <p className="confirm-text">{note}</p>
      <div className="actions">
        <button type="button" className="btn" onClick={close}>
          取消
        </button>
        <button type="button" className="btn danger" onClick={confirm}>
          确认删除
        </button>
      </div>
    </Modal>
  )
}

export function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    function outside(e: Event) {
      if (!ref.current?.contains(e.target as Node)) close()
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('pointerdown', outside)
    window.addEventListener('keydown', escape)
    window.addEventListener('focusin', outside)
    return () => {
      window.removeEventListener('pointerdown', outside)
      window.removeEventListener('keydown', escape)
      window.removeEventListener('focusin', outside)
    }
  }, [open, close])
  return ref
}

export function SaveState({ status }: { status: import('./api').SaveStatus }) {
  return (
    <div className={'save-state ' + status} role="status">
      <span />
      {status === 'failed' ? '未保存' : status === 'saving' ? '正在保存…' : '已自动保存'}
    </div>
  )
}
