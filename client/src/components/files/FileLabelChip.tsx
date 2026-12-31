import type { FileLabelDto } from '../../types/file'

type FileLabelChipProps = {
  label: FileLabelDto
  selected?: boolean
}

function darkenHexColor(hexColor: string, factor = 0.82): string {
  const hex = hexColor.replace('#', '')
  const full = hex.length === 3 ? hex.split('').map((part) => part + part).join('') : hex
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return hexColor

  const value = Number.parseInt(full, 16)
  const channel = (shift: number) => Math.round(((value >> shift) & 255) * factor)
  return `#${[channel(16), channel(8), channel(0)].map((part) => part.toString(16).padStart(2, '0')).join('')}`
}

const FileLabelChip = ({ label, selected = false }: FileLabelChipProps) => {
  const fill = selected ? darkenHexColor(label.hexColor) : label.hexColor
  const ring = darkenHexColor(label.hexColor, 0.62)

  return (
    <span
      className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium text-white"
      style={{
        backgroundColor: fill,
        boxShadow: selected ? `0 0 0 2px #ffffff, 0 0 0 3.5px ${ring}` : undefined,
      }}
    >
      {label.name}
    </span>
  )
}

export default FileLabelChip
