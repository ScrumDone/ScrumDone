import { CheckIcon, FolderIcon } from '@heroicons/react/24/outline'

type FileVisibilityToggleProps = {
  pressed: boolean
  onPressedChange: (pressed: boolean) => void
  label: string
}

const FileVisibilityToggle = ({ pressed, onPressedChange, label }: FileVisibilityToggleProps) => (
  <button
    type="button"
    aria-pressed={pressed}
    onClick={() => onPressedChange(!pressed)}
    className={`mt-3 inline-flex h-9 items-center gap-2 rounded-lg px-3.5 font-segoe-ui text-sm font-medium transition-all active:scale-[0.98] ${
      pressed
        ? 'bg-scrumdone-blue-main text-white shadow-sm hover:bg-[#00A0DD]'
        : 'border border-slate-200 bg-white text-slate-700 shadow-sm hover:border-slate-300 hover:bg-slate-50'
    }`}
  >
    {pressed ? (
      <CheckIcon className="h-4 w-4 stroke-2" />
    ) : (
      <FolderIcon className="h-4 w-4" />
    )}
    {label}
  </button>
)

export default FileVisibilityToggle
