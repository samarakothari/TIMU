import React, { useState } from 'react';
import { Modal } from './ui';
import { api } from '../api/client';
import { useToast } from '../context/ToastContext';
import { REPORT_REASONS } from '../lib/constants';

const ORDER = ['bullying', 'self_harm', 'hate', 'sexual', 'violence', 'doxxing', 'deanonymizing', 'gossip', 'private_convo', 'spam', 'impersonation', 'underage', 'misinformation', 'other'];

export default function ReportDialog({ open, onClose, targetType, targetId, label = 'content', onReported }) {
  const [reason, setReason] = useState(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const { error } = useToast();
  const close = () => { onClose(); setTimeout(() => { setReason(null); setDetails(''); setDone(false); }, 300); };

  const submit = async () => {
    setBusy(true);
    try {
      const r = await api.post('/reports', { targetType, targetId, reason, details });
      setDone(true);
      onReported?.(r);
    } catch (e) {
      if (e.status === 409) setDone(true);
      else error(e);
    } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={close} title={done ? 'Thanks for looking out' : `Report ${label}`}
      footer={done ? <button className="btn btn-primary" onClick={close}>Done</button> : (
        <>
          <button className="btn btn-soft" onClick={close}>Cancel</button>
          <button className="btn btn-danger" disabled={!reason || busy} onClick={submit}>{busy ? 'Sending…' : 'Submit report'}</button>
        </>
      )}>
      {done ? (
        <div className="stack gap-12">
          <p className="muted">Our safety team will review this. Reports are confidential — the person won’t know who reported them.</p>
          {reason === 'self_harm' && <div className="notice info">💜 If someone might be in danger right now, please also tell a trusted adult or contact local emergency services.</div>}
          <p className="muted small">You can also block or mute this person from the post menu so you don’t see their content.</p>
        </div>
      ) : (
        <div className="stack gap-12">
          <p className="muted small">Why are you reporting this? Reports are anonymous.</p>
          <div className="option-list" style={{ maxHeight: 340, overflowY: 'auto' }}>
            {ORDER.map((k) => (
              <button key={k} className={`option ${reason === k ? 'active' : ''}`} onClick={() => setReason(k)}><b>{REPORT_REASONS[k]}</b></button>
            ))}
          </div>
          {reason && (
            <div className="field">
              <label htmlFor="rep-details">Anything else we should know? (optional)</label>
              <textarea id="rep-details" className="textarea" rows={3} maxLength={1000} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Add context that helps our team review this" />
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
