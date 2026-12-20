import React, {useEffect,useRef,useState} from 'react';
import { t as tr } from '../lib/i18n';
import Icon from './Icon';

const RECEIPT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const RECEIPT_MAX = 10 * 1024 * 1024;
const fileSize = (bytes) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

/**
 * Receipt picker (owner, 2026-11-12): a tappable card instead of the browser's file input. Shows a thumbnail (or a
 * PDF mark), the file name, size and where it is kept, with Replace and Remove. Wrong types and files over 10 MB are
 * refused at once (the save checks again). Removing an existing receipt marks it for deletion on save.
 */
export function ReceiptField({ form, setForm, cloudMode, addLabel, disabled=false }) {
  const picker=useRef(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState('');
  const file = form.receipt_file || null;
  const attached = !!file || !!form.receipt_path;
  const isImage = !!file && file.type.startsWith('image/');
  useEffect(() => {
    if (!isImage || typeof URL === 'undefined' || !URL.createObjectURL) { setPreview(''); return undefined; }
    const url = URL.createObjectURL(file); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file, isImage]);
  const pick = (event) => {
    const chosen = event.target.files?.[0];
    event.target.value = '';
    if (!chosen || disabled) return;
    if (!RECEIPT_TYPES.includes(chosen.type) || !chosen.size || chosen.size > RECEIPT_MAX) { setError(tr('Use a JPG, PNG, WebP or PDF receipt smaller than 10 MB.')); return; }
    setError('');
    setForm({ ...form, receipt_file: chosen });
  };
  const remove = () => {
    setError('');
    // A receipt already saved with this record is deleted when the change is saved.
    setForm({ ...form, receipt_file: null, receipt_path: '', receipt_path_to_delete: form.receipt_path_to_delete || form.receipt_path || '' });
  };
  const where = cloudMode ? tr('Stored with your cloud record') : tr('Saved on this device');
  const input = <input ref={picker} type="file" disabled={disabled} hidden={!attached&&!!addLabel} className="tx-receipt-input" accept={RECEIPT_TYPES.join(',')} aria-label={attached ? tr('Replace') : addLabel || tr('Add receipt')} onChange={pick} />;
  return <div className={addLabel?'tx-receipt-wrap owed-picker':'tx-receipt-wrap'}>
    {attached ? <div className="tx-receipt has-file">
      <span className="tx-receipt-thumb" aria-hidden="true">{preview ? <img src={preview} alt="" /> : <Icon name={file && !isImage ? 'doc' : 'receipt'} size={22} />}</span>
      <span className="tx-receipt-text"><strong dir="auto">{file ? file.name : tr('Receipt attached')}</strong><small>{file ? `${fileSize(file.size)} · ${where}` : where}</small></span>
      <label className="tx-receipt-replace">{tr('Replace')}{input}</label>
      <button type="button" className="tx-receipt-remove" disabled={disabled} onClick={remove} aria-label={tr('Remove receipt')}><Icon name="close" size={16} /></button>
    </div> : addLabel ? <>
      <button type="button" disabled={disabled} aria-label={addLabel} className="tx-receipt owed-attach" onClick={()=>picker.current?.click()}>
        <span className="tx-receipt-thumb" aria-hidden="true"><Icon name="receiptAdd" size={22}/></span>
        <span className="tx-receipt-text"><strong>{addLabel}</strong><small>{tr('Photo or PDF · up to 10 MB')}</small></span>
        <Icon name="plus" size={18}/>
      </button>
      {input}
    </> : <label className="tx-receipt">
      <span className="tx-receipt-thumb" aria-hidden="true"><Icon name="receipt" size={22} /></span>
      <span className="tx-receipt-text"><strong>{tr('Add receipt')}</strong><small>{tr('Photo or PDF · up to 10 MB')}</small></span>
      <span className="tx-receipt-plus" aria-hidden="true"><Icon name="plus" size={18} /></span>
      {input}
    </label>}
    {error && <p className="form-error" role="alert">{error}</p>}
  </div>;
}
