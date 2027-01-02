import React, { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { XMarkIcon } from '@heroicons/react/24/outline'
import ReportCompletedFilters from './ReportCompletedFilters'
import ReportPeopleMultiSelect from './ReportPeopleMultiSelect'
import ReportProjectSelect from './ReportProjectSelect'
import ReportSprintSelect from './ReportSprintSelect'
import ReportPreviewFrame from './previews/ReportPreviewFrame'
import {
    DEFAULT_SPRINT_COUNT,
    LIVE_REPORT_TYPES,
    SPRINT_COUNTS,
    getReportType,
    type ReportTypeId,
} from './previews/reportTypes'
import { useReportProject } from '../../hooks/reports/useReportProject'
import { useReportSprint } from '../../hooks/reports/useReportSprint'
import { defaultCompletedFilters, isPeriodValid } from '../../hooks/reports/useCompletedReport'
import { getEnterToSubmitProps } from '../../utils/enterToSubmit'
import { useUsers } from '../../hooks/users/useUsers'
import { REPORT_NAME_MAX_LENGTH } from '../../api/reports'

interface ReportGenerateModalProps {
    onClose: () => void
}

const LABEL_CLASS = 'mb-[6px] block font-segoe-ui text-sm leading-5 text-slate-700 antialiased'
const FIELD_CLASS =
    'h-9 w-full rounded-[10px] border border-slate-200 bg-gray-100 px-3 font-segoe-ui text-sm leading-5 text-slate-800 outline-none transition-colors placeholder:text-slate-500 focus:border-scrumdone-blue-main'
const SELECT_CLASS = `${FIELD_CLASS} cursor-pointer appearance-none`

const ReportGenerateModal: React.FC<ReportGenerateModalProps> = ({ onClose }) => {
    const [name, setName] = useState('')
    const [type, setType] = useState<ReportTypeId>('ProjectPortfolio')
    const [sprintCount, setSprintCount] = useState(DEFAULT_SPRINT_COUNT)
    const [completedFilters, setCompletedFilters] = useState(defaultCompletedFilters)
    const navigate = useNavigate()

    const selected = getReportType(type)
    const projectSelection = useReportProject()
    const sprintSelection = useReportSprint(
        selected.selectsSprint ? projectSelection.projectId : '',
        selected.selectsSprint ?? 'upcoming',
    )
    // Zwykła lista osób, a nie raport obciążenia: każde pobranie raportu zapisuje jego kopię w bazie.
    const users = useUsers(1, 100)
    const people = [...(users.data?.items ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'pl'))

    // null = użytkownik nic nie zmienił, czyli zaznaczeni są wszyscy.
    const [checkedIds, setCheckedIds] = useState<string[] | null>(null)
    const selectedIds = checkedIds ?? people.map((person) => person.id)
    const canGenerate = (() => {
        if (selected.selectsNothing) return true
        if (selected.selectsCompletedFilters) return isPeriodValid(completedFilters)
        if (selected.selectsPeople) return selectedIds.length > 0
        return Boolean(selected.selectsSprint ? sprintSelection.sprintId : projectSelection.projectId)
    })()

    const openReport = () => {
        const params = new URLSearchParams()
        if (selected.selectsCompletedFilters) {
            // Puste filtry pomijamy: brak parametru = bez ograniczenia.
            Object.entries(completedFilters).forEach(([key, value]) => {
                if (value) params.set(key, value)
            })
        } else if (selected.selectsNothing) {
            // Raport bierze wszystkie aktywne projekty, więc w adresie nie ma zakresu.
        } else if (selected.selectsSprint) {
            params.set('sprintId', sprintSelection.sprintId)
        } else if (!selected.selectsPeople) {
            params.set('projectId', projectSelection.projectId)
        } else if (selectedIds.length < people.length) {
            // Brak userId w adresie = wszystkie osoby.
            selectedIds.forEach((userId) => params.append('userId', userId))
        }
        if (selected.selectsSprintCount) params.set('sprints', String(sprintCount))
        if (name.trim()) params.set('name', name.trim())
        navigate({ pathname: `/reports/${type}`, search: params.toString() })
    }

    return (
        <div
            className="fixed inset-0 z-50 flex items-stretch justify-center bg-slate-900/35 sm:items-center sm:px-4"
            onClick={onClose}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="report-generate-title"
                {...getEnterToSubmitProps(openReport, canGenerate)}
                className="flex h-full w-full max-w-[1480px] flex-col bg-white sm:h-auto sm:max-h-[94vh] sm:rounded-[14px] sm:shadow-lg"
                onClick={(event) => event.stopPropagation()}
            >
                <div className="flex items-start justify-between gap-4 px-6 pt-[17px] pb-6">
                    <div>
                        <h2
                            id="report-generate-title"
                            className="font-segoe-ui text-lg leading-6 font-semibold text-slate-900 antialiased"
                        >
                            Wygeneruj raport
                        </h2>
                        <p className="mt-0.5 font-segoe-ui text-sm leading-5 text-slate-500">
                            Wybierz rodzaj raportu i zakres danych. Po prawej zobaczysz, jak będzie wyglądał.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Zamknij okno generowania raportu"
                        className="cursor-pointer rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                    >
                        <XMarkIcon className="h-5 w-5" />
                    </button>
                </div>

                <div className="grid min-h-0 flex-1 grid-cols-1 gap-6 overflow-y-auto px-6 lg:grid-cols-[320px_minmax(0,1fr)]">
                    <div className="space-y-[14px]">
                        <div>
                            <label className={LABEL_CLASS} htmlFor="report-name">
                                Nazwa raportu
                            </label>
                            <input
                                id="report-name"
                                type="text"
                                // Fokus w popupie od razu po otwarciu, żeby Enter generował raport bez klikania w pole.
                                autoFocus
                                maxLength={REPORT_NAME_MAX_LENGTH}
                                value={name}
                                placeholder={selected.name}
                                onChange={(event) => setName(event.target.value)}
                                className={FIELD_CLASS}
                            />
                        </div>

                        <div>
                            <label className={LABEL_CLASS} htmlFor="report-type">
                                Typ raportu
                            </label>
                            <select
                                id="report-type"
                                value={type}
                                onChange={(event) => setType(event.target.value as ReportTypeId)}
                                className={SELECT_CLASS}
                            >
                                {LIVE_REPORT_TYPES.map((option) => (
                                    <option key={option.id} value={option.id}>
                                        {option.name}
                                    </option>
                                ))}
                            </select>
                            <p className="mt-1.5 font-segoe-ui text-xs leading-4 text-slate-500">{selected.question}</p>
                        </div>

                        {selected.selectsCompletedFilters ? (
                            <ReportCompletedFilters
                                value={completedFilters}
                                onChange={setCompletedFilters}
                                labelClassName={LABEL_CLASS}
                                fieldClassName={FIELD_CLASS}
                                selectClassName={SELECT_CLASS}
                            />
                        ) : (
                            <div>
                                <label className={LABEL_CLASS} htmlFor="report-scope">
                                    {selected.selectsNothing ? 'Zakres' : selected.selectsPeople ? 'Osoby' : 'Projekt'}
                                </label>
                                {selected.selectsNothing ? (
                                    <p id="report-scope" className={`${FIELD_CLASS} flex items-center text-slate-500`}>
                                        Wszystkie aktywne projekty
                                    </p>
                                ) : selected.selectsPeople ? (
                                    <ReportPeopleMultiSelect
                                        id="report-scope"
                                        people={people}
                                        selectedIds={selectedIds}
                                        onChange={setCheckedIds}
                                        isLoading={users.isLoading}
                                        isError={users.isError}
                                        className={SELECT_CLASS}
                                    />
                                ) : (
                                    <ReportProjectSelect id="report-scope" selection={projectSelection} className={SELECT_CLASS} />
                                )}
                            </div>
                        )}

                        {selected.selectsSprint && (
                            <div>
                                <label className={LABEL_CLASS} htmlFor="report-sprint">
                                    Sprint
                                </label>
                                <ReportSprintSelect id="report-sprint" selection={sprintSelection} className={SELECT_CLASS} />
                            </div>
                        )}

                        {selected.selectsSprintCount && (
                            <div>
                                <label className={LABEL_CLASS} htmlFor="report-sprint-count">
                                    Liczba ostatnich sprintów
                                </label>
                                <select
                                    id="report-sprint-count"
                                    value={sprintCount}
                                    onChange={(event) => setSprintCount(Number(event.target.value))}
                                    className={SELECT_CLASS}
                                >
                                    {SPRINT_COUNTS.map((count) => (
                                        <option key={count} value={count}>
                                            {count}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>

                    <div className="flex h-full min-w-0 flex-col rounded-[14px] border border-slate-200 bg-slate-50 px-[15px] py-[14px]">
                        <h3 className="mb-[9px] font-segoe-ui text-[13px] leading-5 font-normal text-slate-700 antialiased">Podgląd (przykładowe dane)</h3>
                        <ReportPreviewFrame key={selected.id}>
                            <selected.Preview />
                        </ReportPreviewFrame>
                        <p className="mt-2 font-segoe-ui text-xs leading-4 text-slate-500">{selected.description}</p>
                    </div>
                </div>

                <div className="flex items-center justify-end gap-4 px-6 pt-5 pb-4">
                    <button
                        type="button"
                        onClick={onClose}
                        className="h-[42px] w-[91px] cursor-pointer rounded-[10px] border border-slate-200 bg-white font-segoe-ui text-sm text-slate-800 hover:bg-slate-50"
                    >
                        Anuluj
                    </button>
                    <button
                        type="button"
                        onClick={openReport}
                        disabled={!canGenerate}
                        className="h-[42px] w-[116px] cursor-pointer rounded-[10px] bg-scrumdone-blue-main font-segoe-ui text-sm text-white hover:bg-[#00A0DD] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        Wygeneruj
                    </button>
                </div>
            </div>
        </div>
    )
}

export default ReportGenerateModal
