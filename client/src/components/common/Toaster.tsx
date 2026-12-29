import React, { useSyncExternalStore } from 'react'
import { CheckCircleIcon, ExclamationCircleIcon, InformationCircleIcon, XMarkIcon } from '@heroicons/react/24/outline'
import { dismissToast, getToasts, subscribeToasts, type ToastTone } from '../../lib/toast'

const TONE: Record<ToastTone, { Icon: typeof CheckCircleIcon; box: string; icon: string }> = {
    error: { Icon: ExclamationCircleIcon, box: 'border-scrumdone-red-300 bg-white', icon: 'text-scrumdone-red-600' },
    success: { Icon: CheckCircleIcon, box: 'border-scrumdone-green-300 bg-white', icon: 'text-scrumdone-green-600' },
    info: { Icon: InformationCircleIcon, box: 'border-scrumdone-blue-200 bg-white', icon: 'text-scrumdone-blue-main' },
}

/** Miejsce na toasty (prawy dolny róg). Renderowane raz, w main.tsx. */
const Toaster: React.FC = () => {
    const toasts = useSyncExternalStore(subscribeToasts, getToasts)

    return (
        // aria-live: czytnik ekranu przeczyta nowy toast bez przenoszenia fokusu.
        <div
            aria-live="polite"
            className="pointer-events-none fixed bottom-4 right-4 z-[1000] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2 print:hidden"
        >
            {toasts.map((toast) => {
                const { Icon, box, icon } = TONE[toast.tone]
                return (
                    <div
                        key={toast.id}
                        role={toast.tone === 'error' ? 'alert' : 'status'}
                        className={`pointer-events-auto flex items-start gap-3 rounded-[12px] border px-4 py-3 font-segoe-ui shadow-[0_12px_32px_rgba(15,23,42,0.12)] ${box}`}
                    >
                        <Icon className={`mt-0.5 h-5 w-5 shrink-0 ${icon}`} aria-hidden="true" />
                        <p className="m-0 min-w-0 flex-1 text-[14px] leading-5 text-slate-800">{toast.message}</p>
                        <button
                            type="button"
                            onClick={() => dismissToast(toast.id)}
                            className="-mr-1 shrink-0 cursor-pointer rounded p-0.5 text-slate-400 transition-colors hover:text-slate-700"
                            aria-label="Zamknij komunikat"
                        >
                            <XMarkIcon className="h-4 w-4" />
                        </button>
                    </div>
                )
            })}
        </div>
    )
}

export default Toaster
