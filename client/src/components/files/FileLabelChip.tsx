import type { FileLabelDto } from '../../types/file'

type FileLabelChipProps = {
  label: FileLabelDto
}

const FileLabelChip = ({ label }: FileLabelChipProps) => (
  <span
    className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium text-white"
    style={{ backgroundColor: label.hexColor }}
  >
    {label.name}
  </span>
)

export default FileLabelChip
