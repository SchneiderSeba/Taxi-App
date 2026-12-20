import { useId, useState } from 'react';
import { ModalDialog } from './ModalDialog';

export function ConfirmAction({ label, confirmLabel, question, onConfirm, disabled }: {
  label: string; confirmLabel: string; question: string; onConfirm: () => void; disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const title = useId();
  return <>
    <button type="button" className="ui-button ui-danger" disabled={disabled} onClick={() => setOpen(true)}>{label}</button>
    {open && <ModalDialog titleId={title} onClose={() => setOpen(false)} className="max-w-sm p-5">
      <h2 className="ui-subtitle" id={title}>{question}</h2>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" className="ui-button" data-initial-focus onClick={() => setOpen(false)}>Volver</button>
        <button type="button" className="ui-button ui-danger" onClick={() => { setOpen(false); onConfirm(); }}>{confirmLabel}</button>
      </div>
    </ModalDialog>}
  </>;
}
