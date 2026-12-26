import { CheckCircle2, XCircle } from 'lucide-react'
import { createContext, useContext, useState, type ReactNode } from 'react'

type Toast = { id: number; message: string; isError: boolean }
type ToastContextValue = { success: (message: string) => void; error: (error: unknown) => void }

const ToastContext = createContext<ToastContextValue | null>(null)
let nextId = 1

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  function show(message: string, isError: boolean) {
    const id = nextId++
    setToasts((current) => [...current, { id, message, isError }])
    setTimeout(() => setToasts((current) => current.filter((toast) => toast.id !== id)), 5000)
  }

  const value = {
    success: (message: string) => show(message, false),
    error: (error: unknown) =>
      show(error instanceof Error ? error.message : 'Something went wrong.', true),
  }
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed bottom-4 right-4 z-[3000] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="flex items-start gap-2.5 rounded-card border border-line-strong bg-surface px-4 py-3 text-[15px] shadow-lg"
          >
            {toast.isError ? (
              <XCircle className="mt-0.5 size-5 shrink-0 text-danger-ink" aria-hidden />
            ) : (
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success-ink" aria-hidden />
            )}
            {toast.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const value = useContext(ToastContext)
  if (!value) throw new Error('useToast must be used inside ToastProvider')
  return value
}
