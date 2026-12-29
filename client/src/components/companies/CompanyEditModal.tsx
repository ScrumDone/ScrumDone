import React from 'react';
import { PlusIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { companyModalOverlayClass, companyModalPanelClass } from './companyModalClasses';
import { getEnterToSubmitProps } from '../../utils/enterToSubmit';

export type CompanyEditDraft = {
  name: string;
  nip: string;
  krs: string;
  regon: string;
  address: string;
};

type CompanyEditModalProps = {
  isOpen: boolean;
  draft: CompanyEditDraft;
  onClose: () => void;
  onSave: () => void;
  onDelete: () => void;
  onDraftChange: (updater: (prev: CompanyEditDraft) => CompanyEditDraft) => void;
  // Otwiera wspólne okno CompanyEventModal (to samo co w zakładce "Historia współpracy")
  onAddEvent: () => void;
  isSaving?: boolean;
  errorMessage?: string | null;
};

const CompanyEditModal: React.FC<CompanyEditModalProps> = ({
  isOpen,
  draft,
  onClose,
  onSave,
  onDelete,
  onDraftChange,
  onAddEvent,
  isSaving = false,
  errorMessage = null,
}) => {
  if (!isOpen) return null;

  // Enter zatwierdza popup tak jak przycisk (warunek = !disabled przycisku).
  const enterToSubmit = getEnterToSubmitProps(onSave, !isSaving);

  return (
    <>
      {/* GŁÓWNY MODAL EDYCJI */}
      <div className={`${companyModalOverlayClass} z-50`} onClick={onClose}>
        <div
          className={`${companyModalPanelClass} overflow-hidden`}
          onClick={(e) => e.stopPropagation()}
          {...enterToSubmit}
        >
          <div className="flex items-start justify-between px-6 pb-4 pt-8">
            <div>
              <h2 className="mb-1 text-[18px] font-semibold tracking-[-0.44px] text-slate-900">Edytuj firmę</h2>
              <p className="text-sm leading-5 tracking-[-0.15px] text-slate-500">Zaktualizuj informacje o firmie</p>
            </div>
            <button type="button" onClick={onClose} className="rounded-md p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900">
              <XMarkIcon className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="name">Nazwa firmy</label>
              <input id="name" type="text" value={draft.name} onChange={(e) => onDraftChange((p) => ({ ...p, name: e.target.value }))} className="w-full rounded-lg border border-slate-100 bg-slate-100 px-3 py-2.5 text-sm outline-none focus:border-scrumdone-blue-main" />
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {['nip', 'krs', 'regon'].map((field) => (
                <div key={field}>
                  <label className="mb-2 block text-sm font-medium text-slate-700 uppercase">{field}</label>
                  <input type="text" value={draft[field as keyof CompanyEditDraft]} onChange={(e) => onDraftChange((p) => ({ ...p, [field]: e.target.value }))} className="w-full rounded-lg border border-slate-100 bg-slate-100 px-3 py-2.5 text-sm outline-none focus:border-scrumdone-blue-main" />
                </div>
              ))}
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700" htmlFor="address">Adres</label>
              <textarea id="address" value={draft.address} onChange={(e) => onDraftChange((p) => ({ ...p, address: e.target.value }))} rows={3} className="w-full resize-none rounded-lg border border-slate-100 bg-slate-100 px-3 py-2.5 text-sm outline-none focus:border-scrumdone-blue-main" />
            </div>

            <div className="border-t border-slate-200 pt-5">
              <h3 className="mb-1 text-[18px] font-medium text-slate-800">Historia współpracy</h3>
              <p className="text-sm text-slate-500">Dodaj wydarzenie do historii współpracy z firmą</p>
              <button type="button" onClick={onAddEvent} className="mt-4 flex w-full items-center justify-center gap-3 rounded-[10px] border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-900 hover:bg-slate-50">
                <PlusIcon className="h-4 w-4" /> <span>Dodaj wydarzenie do historii</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3 px-6 py-4 [&>button]:shrink-0 [&>button]:whitespace-nowrap">
            <button 
              onClick={() => {
                if (window.confirm('Czy na pewno chcesz usunąć tę firmę? Ta akcja jest nieodwracalna.')) {
                  onDelete();
                }
              }} 
              disabled={isSaving}
              className="mr-auto rounded-lg px-4 py-2 text-sm font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-50"            >
              Usuń firmę
            </button>
            
            {errorMessage && <p className="mr-auto min-w-0 flex-1 text-sm text-red-600">{errorMessage}</p>}
            <button onClick={onClose} disabled={isSaving} className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Anuluj</button>
            <button onClick={onSave} disabled={isSaving} className="rounded-lg bg-scrumdone-blue-main px-4 py-2 text-sm font-medium text-white hover:bg-[#00A0DD] disabled:opacity-50">
              {isSaving ? 'Zapisywanie…' : 'Zapisz zmiany'}
            </button>
          </div>
        </div>
      </div>

    </>
  );
};

export default CompanyEditModal;