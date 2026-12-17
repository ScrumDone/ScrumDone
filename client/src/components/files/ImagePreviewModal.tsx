import React, { useEffect } from 'react'
import { XMarkIcon } from '@heroicons/react/24/outline'

type ImagePreviewModalProps = {
    isOpen: boolean
    imageUrl: string
    imageAlt: string
    title: string
    description: string
    onClose: () => void
}

const ImagePreviewModal: React.FC<ImagePreviewModalProps> = ({ isOpen, imageUrl, imageAlt, title, description, onClose }) => {
    useEffect(() => {
        if (!isOpen) return

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                onClose()
            }
        }

        document.addEventListener('keydown', handleKeyDown)
        return () => document.removeEventListener('keydown', handleKeyDown)
    }, [isOpen, onClose])

    if (!isOpen) return null

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            role="dialog"
            aria-modal="true"
            onClick={onClose}
        >
            <div
                className="relative mx-auto w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-xl"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="border-b border-slate-200 px-4 py-3">
                    <div className="relative">
                        <div className="min-w-0 pr-10">
                            <h2 className="truncate text-base font-semibold text-slate-900">{title}</h2>
                            <p className="mt-1 text-xs text-slate-500">{description}</p>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            className="absolute -right-1 -top-1 inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-900 transition duration-150 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-300"
                            aria-label="Zamknij podgląd obrazu"
                        >
                            <XMarkIcon className="h-4 w-4" />
                        </button>
                    </div>
                </div>

                <div className="flex max-h-[55vh] items-center justify-center overflow-hidden bg-slate-100 p-3">
                    <img
                        src={imageUrl}
                        alt={imageAlt}
                        className="max-h-[50vh] max-w-full rounded-xl object-contain"
                    />
                </div>
            </div>
        </div>
    )
}

export default ImagePreviewModal
