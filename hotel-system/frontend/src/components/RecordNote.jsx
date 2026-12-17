import { useEffect, useId, useRef, useState } from 'react';
import { Loader2, StickyNote } from 'lucide-react';
import api from '../services/api';

function NoteDialog({ note, subject, endpoint, placeholder, onClose, onSaved }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const fieldId = useId();
  const [draft, setDraft] = useState(note ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      const { data } = await api.put(endpoint, { note: draft });
      onSaved(data.data.note);
      onClose();
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể lưu ghi chú. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-surface-900/50"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
    >
      <form onSubmit={handleSubmit} className="space-y-4 p-6">
        <h3 id={titleId} className="break-words font-bold text-surface-900">Ghi chú · {subject}</h3>
        <div>
          <label htmlFor={fieldId} className="mb-1.5 block text-xs font-semibold text-surface-600">Nội dung</label>
          <textarea
            id={fieldId}
            className="input-field resize-y"
            rows={4}
            maxLength={1000}
            placeholder={placeholder}
            value={draft}
            disabled={saving}
            onChange={(event) => setDraft(event.target.value)}
          />
        </div>
        {error && <p role="alert" className="text-sm text-danger-600">{error}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} disabled={saving} className="btn-secondary">Hủy</button>
          <button type="submit" disabled={saving} className="btn-primary flex items-center gap-2">
            {saving && <Loader2 size={14} className="animate-spin" />}
            Lưu ghi chú
          </button>
        </div>
      </form>
    </dialog>
  );
}

export default function RecordNote({ note, subject, endpoint, placeholder, onSaved }) {
  const [editing, setEditing] = useState(false);

  return (
    <>
      <button
        type="button"
        aria-label={`${note ? 'Sửa' : 'Thêm'} ghi chú cho ${subject}`}
        onClick={() => setEditing(true)}
        className="flex items-start gap-1.5 rounded-md text-left text-xs text-primary-700 hover:underline"
      >
        <StickyNote size={14} className="shrink-0" aria-hidden="true" />
        <span className="line-clamp-2 w-32 whitespace-pre-line break-words">{note || 'Thêm ghi chú'}</span>
      </button>
      {editing && (
        <NoteDialog
          note={note}
          subject={subject}
          endpoint={endpoint}
          placeholder={placeholder}
          onClose={() => setEditing(false)}
          onSaved={onSaved}
        />
      )}
    </>
  );
}
