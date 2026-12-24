import React, { useMemo, useState } from 'react';
import Icon from './Icon';
import CardArt from './CardArt';
import AccountTile, { ACCOUNT_TYPES, typeMeta } from './AccountTile';
import { evaluate, press } from '../lib/calc';
import { CURRENCIES, currencyName } from '../lib/fx';
import { currencySymbol, getFormatLocale, number } from '../lib/format';
import { EmvChip, Contactless, CHIPS } from './EmvChip';
import { Sheet, Toggle } from './ui';
import BrandLogo from './BrandLogo';
import { t as tr } from '../lib/i18n';
import { INSTITUTIONS, INSTITUTION_COUNTRIES, searchInstitutions, institutionLogoUrl } from '../lib/institutions';
import { extractQrImage } from '../lib/qrImageProcessing';
import { supportsAccountQr } from '../lib/accountQrEligibility';
import { isLoyaltyType } from '../lib/loyaltyCards';
import { usePillGlide } from '../lib/pillGlide';

const PAD = ['7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '.', '0', '⌫', '+'];

/** Full-height add/edit account screen with a live preview card, as in the account setup design. */
export default function AccountSheet({ base = 'PHP', country = 'PH', qrCode = '', qrCodeDisplay = '', form, setForm, accounts = [], editing, cloudMode, busy, error, onSave, onClose, onAddBank, onSelectLoyalty }) {
  const [openMore, setOpenMore] = useState(!!form.institution_name);
  const kindRow = usePillGlide(form.cardKind);
  const [institutionQuery, setInstitutionQuery] = useState(form.institution_name || '');
  const [institutionCountry, setInstitutionCountry] = useState(INSTITUTION_COUNTRIES.includes(country) ? country : 'PH');
  const [manualInstitution, setManualInstitution] = useState(!!form.institution_name && !INSTITUTIONS.some(item => item.country === (INSTITUTION_COUNTRIES.includes(country) ? country : 'PH') && item.name.toLowerCase() === form.institution_name.toLowerCase()));
  const institutionOptions = useMemo(() => searchInstitutions(institutionCountry, institutionQuery, form.account_type), [institutionCountry, institutionQuery, form.account_type]);
  const hasNumber = form.account_type === 'card' || form.account_type === 'bank';
  const qrEligible = supportsAccountQr(form.account_type);
  const qrIsEwallet = form.account_type === 'e_wallet';
  const bankAccounts = accounts.filter(account => account.account_type === 'bank' && !account.is_archived);
  const ewalletAccounts = accounts.filter(account => account.account_type === 'e_wallet' && !account.is_archived);
  const debitCard = form.account_type === 'card' && form.cardKind !== 'credit';
  const creditCard = form.account_type === 'card' && form.cardKind === 'credit';
  const amountOf = (v) => evaluate(String(v || '').replace(/[^\d.+−×÷]/g, '').replace(/-/g, '−'));
  const creditLimit = amountOf(form.creditLimit);
  const owedNow = String(form.owedNow || '').trim() ? amountOf(form.owedNow) : 0;
  const creditValid = !creditCard || (Number.isFinite(creditLimit) && creditLimit > 0 && Number.isFinite(owedNow) && owedNow >= 0);
  const linkedBank = bankAccounts.find(account => account.id === form.linkedBankId);
  const [pad, setPad] = useState(false);
  const [qrError, setQrError] = useState('');
  const [qrUploading, setQrUploading] = useState(false);
  const storedQrValue = form.qrCode !== undefined ? form.qrCode : qrCode;
  const currentQrCode = typeof storedQrValue === 'string' && storedQrValue.startsWith('data:image/png;base64,') ? storedQrValue : (storedQrValue ? qrCodeDisplay : '');
  const handleQrUpload = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { setQrError(tr('Choose a PNG, JPG or WebP image.')); return; }
    if (file.size > 8 * 1024 * 1024) { setQrError(tr('QR image must be 8 MB or smaller.')); return; }
    setQrError('');
    setQrUploading(true);
    try {
      const objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        try {
          if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth > 8192 || image.naturalHeight > 8192 || image.naturalWidth * image.naturalHeight > 16_000_000) throw new Error('dimensions');
          const dataUrl = extractQrImage(image);
          if (dataUrl.length > 1_200_000) throw new Error('large');
          set({ qrCode: dataUrl });
        } catch (error) { setQrError(tr(error?.message === 'qr_not_detected' ? 'Could not find a QR code in this photo. Try a clearer, closer image.' : 'Could not process this QR image. Try a smaller or clearer image.')); }
        finally { URL.revokeObjectURL(objectUrl); setQrUploading(false); }
      };
      image.onerror = () => { URL.revokeObjectURL(objectUrl); setQrError(tr('Could not read this image. Please choose another file.')); setQrUploading(false); };
      image.src = objectUrl;
    } catch { setQrError(tr('Could not read this image. Please choose another file.')); setQrUploading(false); }
  };
  const meta = typeMeta(form.account_type);
  const color = form.color || meta.color; const icon = form.icon || meta.icon;
  const balance = evaluate(String(form.opening_balance || '').replace(/[^\d.+−×÷]/g, '').replace(/-/g, '−'));
  const code = CURRENCIES.includes(form.currency) ? form.currency : base;
  const currency = [code, currencyName(code, getFormatLocale()), currencySymbol(code)];
  const label = editing ? 'Edit account' : 'Add account';
  const set = (patch) => setForm({ ...form, ...patch });

  return <Sheet label={label} onClose={onClose} size="wide" hideClose className="acct-sheet">{(close) => <form className="acct-form" onSubmit={onSave}>
    <div className="acct-head"><button type="button" className="tx-round" onClick={close} aria-label={tr('Close {name}', { name: label })}><Icon name="back" size={18} /></button><h2>{editing ? tr('Edit Account') : tr('Add Account')}</h2><span className="tx-round ghost" /></div>
    <div className="acct-preview">{form.account_type === 'card' ? <CardArt a={{ id: 'preview', name: form.institution_name || form.name.trim() || tr('Your card'), institution_name: form.institution_name || form.name.trim() || tr('Your card'), account_type: form.account_type, mask: form.mask || '0000', balance: debitCard && linkedBank ? Number(linkedBank.balance || 0) : creditCard ? (creditValid ? creditLimit - owedNow : 0) : (Number.isFinite(balance) ? balance : 0), currency: currency[0], brand: form.cardNetwork || 'blue', chip: form.chip, contactless: form.contactless, cardKind: form.cardKind }} show cardNetwork={form.cardNetwork} qrCode={currentQrCode} /> : <AccountTile a={{ name: form.institution_name || form.name.trim() || tr(meta.label), account_type: form.account_type, institution_name: form.institution_name, cardKind: form.cardKind, brand: form.brand, mask: hasNumber ? form.mask : '', balance: Number.isFinite(balance) ? balance : 0, currency: currency[0] }} style={{ color, icon }} size="preview" qrCode={currentQrCode} />}</div>

    <div className="acct-panel">
      <label className="acct-label" htmlFor="acct-type">{tr('Account type')}</label>
      <div className="acct-field select"><span><strong>{tr(meta.label)}</strong><small>{tr(meta.sub)}</small></span><span className="acct-field-icon" style={{ color }}><Icon name={meta.icon} size={18} /></span><Icon name="down" size={16} />
        <select id="acct-type" aria-label={tr('Account type')} value={form.account_type} onChange={e => { const nextType = e.target.value; if (isLoyaltyType(nextType)) { onSelectLoyalty?.(nextType); return; } if (nextType === 'cash') { const previousInstitution = String(form.institution_name || ''); set({ account_type: nextType, institution_name: '', ...(form.name === previousInstitution ? { name: '' } : {}) }); } else set({ account_type: nextType }); }}>{ACCOUNT_TYPES.map(t => <option key={t.value} value={t.value}>{tr(t.label)}</option>)}</select></div>

      {!['card', 'cash'].includes(form.account_type) && <div className="acct-institution">
        <label className="acct-label" htmlFor="acct-inst-search">{tr('Bank / institution')}</label>
        <label className="search-field acct-institution-search"><Icon name="search" size={17} /><input id="acct-inst-search" autoComplete="off" value={manualInstitution ? form.institution_name : institutionQuery} onChange={e => { setInstitutionQuery(e.target.value); if (manualInstitution) set({ institution_name: e.target.value, name: e.target.value }); }} placeholder={tr('Search banks and providers')} aria-label={tr('Search banks and providers')} /></label>
        <label className="acct-label" htmlFor="acct-inst-country">{tr('Institution country')}</label>
        <select id="acct-inst-country" className="acct-input acct-institution-country" value={institutionCountry} onChange={e => { setInstitutionCountry(e.target.value); setInstitutionQuery(''); const selected = INSTITUTIONS.find(item => item.name.toLowerCase() === (form.institution_name || '').toLowerCase()); if (selected && selected.country !== e.target.value) set({ institution_name: '' }); setManualInstitution(false); }}>
          {INSTITUTION_COUNTRIES.map(code => <option key={code} value={code}>{({ PH: 'Philippines', US: 'United States', GB: 'United Kingdom', CA: 'Canada', AU: 'Australia', SG: 'Singapore', IN: 'India', MY: 'Malaysia', NZ: 'New Zealand' })[code]}</option>)}
        </select>
        {!manualInstitution && <div className="acct-institution-options" role="listbox" aria-label={tr('Matching institutions')}>
          {institutionOptions.map(item => <button type="button" role="option" aria-selected={form.institution_name === item.name} key={item.id} className={form.institution_name === item.name ? 'selected' : ''} onClick={() => { set({ institution_name: item.name, name: item.name }); setInstitutionQuery(item.name); setManualInstitution(false); }}>
            <span className="acct-institution-option-copy"><strong>{item.name}</strong><small>{item.kind === 'ewallet' ? tr('E-wallet') : item.kind === 'lender' ? tr('Credit') : tr('Bank')}</small></span><span className="acct-institution-option-trailing">{form.institution_name === item.name && <Icon name="check" size={16} />}<span className="acct-institution-option-logo"><BrandLogo src={institutionLogoUrl(item.name)} size={28} /></span></span>
          </button>)}
          {!institutionOptions.length && <p className="acct-hint">{tr('No matching institutions. Enter the name manually.')}</p>}
        </div>}
        <button type="button" className="acct-manual-toggle" onClick={() => { setManualInstitution(v => !v); setInstitutionQuery(''); if (!manualInstitution) set({ institution_name: form.institution_name || '' }); }} aria-pressed={manualInstitution}>{manualInstitution ? tr('Choose from institution list') : tr('Not listed? Enter institution manually')}</button>
        {manualInstitution && <input className="acct-input" maxLength="100" value={form.institution_name} onChange={e => set({ institution_name: e.target.value, name: e.target.value })} placeholder={tr('Enter bank or provider name')} aria-label={tr('Manual institution name')} />}
      </div>}

      {qrEligible && <div className="acct-qr-upload">
        <div className="acct-qr-upload-copy"><strong>{tr(qrIsEwallet ? 'E-wallet QR code' : 'Bank QR code')}</strong><small>{tr(qrIsEwallet ? 'Add your e-wallet QR code to display it on the account card.' : 'Add your bank QR code to display it on the account card.')}</small></div>
        <input id="acct-qr-file" className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" onChange={handleQrUpload} disabled={qrUploading} />
        <label className="acct-qr-pick" htmlFor="acct-qr-file"><Icon name="upload" size={16} />{qrUploading ? tr('Processing…') : currentQrCode ? tr('Replace QR code') : tr('Upload QR code')}</label>
        {qrUploading && <p className="form-note" role="status">{tr('Processing QR image…')}</p>}{currentQrCode && <div className="acct-qr-selected"><img src={currentQrCode} alt={tr(qrIsEwallet ? 'E-wallet QR code preview' : 'Bank QR code preview')} /><button type="button" className="link-button danger" onClick={() => { set({ qrCode: '' }); setQrError(''); }}>{tr('Remove')}</button></div>}
        {qrError && <p className="form-error" role="alert">{qrError}</p>}
      </div>}

      {form.account_type === 'card' && <>
        <span className="acct-label">{tr('Card kind')}</span>
        <div className="seg-control two" ref={kindRow} role="group" aria-label={tr('Card kind')}>{[['debit', 'Debit'], ['credit', 'Credit']].map(([k, l]) => <button type="button" key={k} className={form.cardKind === k ? 'selected' : ''} aria-pressed={form.cardKind === k} onClick={() => set({ cardKind: k })}>{l}</button>)}</div>
        <label className="acct-label" htmlFor="acct-linked-bank">{debitCard ? tr('Linked bank account') : tr('Issuing bank')}</label>
        {bankAccounts.length ? <div className="acct-field select acct-bank-pick">
          <span><strong>{linkedBank ? (linkedBank.institution_name || linkedBank.name) : tr('Choose a bank account')}</strong><small>{linkedBank ? (creditCard ? tr('Issuer only. Its balance is not used') : `${tr('Bank account')} · ${linkedBank.currency || base}`) : debitCard ? tr('Shares this bank account’s balance') : tr('Optional')}</small></span>
          <span className="acct-bank-logo" aria-hidden="true"><BrandLogo src={linkedBank ? institutionLogoUrl(linkedBank.institution_name || linkedBank.name) : ''} size={64} fallback={linkedBank ? undefined : <Icon name="bank" size={18} />} /></span>
          <Icon name="down" size={16} />
          <select id="acct-linked-bank" aria-label={debitCard ? tr('Linked bank account') : tr('Issuing bank')} value={form.linkedBankId || ''} required={debitCard} onChange={e => {
            if (e.target.value === '__add') { onAddBank?.(); return; }
            const selected = bankAccounts.find(account => account.id === e.target.value);
            const inst = selected ? (selected.institution_name || selected.name) : '';
            set({ linkedBankId: e.target.value, institution_name: inst, name: inst, ...(selected?.currency ? { currency: selected.currency } : {}) });
          }}>
            <option value="">{tr('Choose a bank account')}</option>
            {bankAccounts.map(account => <option key={account.id} value={account.id}>{account.institution_name || account.name}{account.mask ? ` •••• ${account.mask}` : ''} ({account.currency || base})</option>)}
            {onAddBank && <option value="__add">{tr('+ Add a bank account')}</option>}
          </select>
        </div> : <button type="button" className="acct-field acct-add-bank" onClick={() => onAddBank?.()}><span><strong>{tr('Add a bank account')}</strong><small>{debitCard ? tr('A debit card uses its bank account’s balance') : tr('Optional for credit cards')}</small></span><span className="acct-bank-logo"><Icon name="plus" size={18} /></span><Icon name="chevron" size={16} /></button>}
        {ewalletAccounts.length > 0 && <>
          <label className="acct-label" htmlFor="acct-linked-ewallet">{tr('Link to e-wallet (optional)')}</label>
          <div className="acct-field select">
            <span><strong>{ewalletAccounts.find(account => account.id === form.linkedEwalletId)?.institution_name || ewalletAccounts.find(account => account.id === form.linkedEwalletId)?.name || tr('No e-wallet linked')}</strong><small>{tr('For cards issued by or connected to an e-wallet')}</small></span>
            <Icon name="down" size={16} />
            <select id="acct-linked-ewallet" aria-label={tr('Link to e-wallet (optional)')} value={form.linkedEwalletId || ''} onChange={e => set({ linkedEwalletId: e.target.value })}>
              <option value="">{tr('No e-wallet linked')}</option>
              {ewalletAccounts.map(account => <option key={account.id} value={account.id}>{account.institution_name || account.name}</option>)}
            </select>
          </div>
        </>}
        <span className="acct-label">{tr('Card network')}</span>
        <div className="acct-network-row" role="group" aria-label={tr('Card network')}>
          {[['visa', 'Visa'], ['mastercard', 'Mastercard'], ['amex', 'Amex'], ['discover', 'Discover'], ['other', tr('Other')]].map(([value, name]) => <button type="button" key={value} className={`acct-net net-${value}${(form.cardNetwork || '') === value ? ' selected' : ''}`} aria-pressed={(form.cardNetwork || '') === value} aria-label={name} onClick={() => set({ cardNetwork: value })}>
            <span className="acct-net-mark" aria-hidden="true">{value === 'mastercard' ? <><i /><i /></> : value === 'visa' ? 'VISA' : value === 'amex' ? 'AMEX' : value === 'discover' ? <><b>D</b><i /></> : '—'}</span>
            <small>{name}</small>
          </button>)}
        </div>
      </>}
      {hasNumber && <>
        <label className="acct-label" htmlFor="acct-mask">{form.account_type === 'card' ? tr('Card number · last 4 digits') : tr('Account number · last 4 digits')}</label>
        <div className="acct-input acct-mask"><span aria-hidden="true">•••• •••• ••••</span><input id="acct-mask" inputMode="numeric" autoComplete="off" pattern="\d{4}" title={tr('Exactly 4 digits')} value={form.mask || ''} onChange={e => set({ mask: e.target.value.replace(/\D/g, '').slice(0, 4) })} placeholder="1234" aria-describedby="acct-mask-hint" /></div>
        <p className="acct-hint" id="acct-mask-hint">{tr('Optional. Last 4 digits only — never a full number, CVV or PIN.')}</p>
      </>}

      {!debitCard && <>
      <label className="acct-label" htmlFor="acct-currency">{tr('Account currency')}</label>
      <div className="acct-field select"><span><strong>{currency[0]}</strong><small>{currency[1]}</small></span><span className="acct-field-icon" style={{ color }}>{currency[2]}</span><Icon name="chevron" size={16} />
        <select id="acct-currency" aria-label={tr('Account currency')} value={currency[0]} onChange={e => set({ currency: e.target.value })} disabled={editing && cloudMode}>{CURRENCIES.map(c => <option key={c} value={c}>{c} · {currencyName(c, getFormatLocale())}</option>)}</select></div>

      </>}
      {creditCard && <>
      <label className="acct-label" htmlFor="acct-limit">{tr('Credit limit')}</label>
      <input className="acct-input acct-amount" id="acct-limit" inputMode="decimal" required value={form.creditLimit || ''} onChange={e => set({ creditLimit: e.target.value.replace(/[^\d.]/g, '') })} placeholder={number(50000)} />
      <label className="acct-label" htmlFor="acct-owed">{tr('Amount already owed')}</label>
      <input className="acct-input acct-amount" id="acct-owed" inputMode="decimal" value={form.owedNow || ''} onChange={e => set({ owedNow: e.target.value.replace(/[^\d.]/g, '') })} placeholder="0.00" aria-describedby="acct-owed-hint" />
      <p className="acct-hint" id="acct-owed-hint">{tr('Optional. What you owe on this card today. Spending on a credit card is owed to the issuer; it is never taken from a bank account.')}</p>
      </>}
      {!debitCard && !creditCard && <>
      <label className="acct-label" htmlFor="acct-balance">{editing ? tr('Opening balance') : tr('Starting balance')}</label>
      <div className="acct-input with-action">
        <input id="acct-balance" inputMode="decimal" value={form.opening_balance} onChange={e => set({ opening_balance: e.target.value.replace(/[^\d.+\-−×÷*/]/g, '').replace(/\*/g, '×').replace(/\//g, '÷') })} placeholder={tr('Starting balance (e.g. 5,000)')} />
        <button type="button" onClick={() => setPad(v => !v)} aria-label={pad ? tr('Hide calculator') : tr('Show calculator')} aria-pressed={pad}><Icon name="calc" size={18} /></button>
      </div>
      {pad && <div className="acct-pad">{PAD.map(k => <button type="button" key={k} className={/[÷×−+]/.test(k) ? 'op' : ''} onClick={() => set({ opening_balance: press(String(form.opening_balance || '').replace(/^0$/, ''), k) })}>{k === '⌫' ? <Icon name="backspace" size={18} /> : k}</button>)}<button type="button" className="eq" onClick={() => set({ opening_balance: Number.isFinite(balance) ? String(balance) : '' })}>=</button></div>}
      </>}


      {form.account_type === 'card' && <>
        <span className="acct-label">{tr('Chip')}</span>
        <div className="chip-picks" role="radiogroup" aria-label={tr('Chip color')}>{CHIPS.map(([id, name]) => <button type="button" key={id} role="radio" aria-checked={form.chip === id} aria-label={`${name} chip`} className={form.chip === id ? 'on' : ''} onClick={() => set({ chip: id })}><EmvChip finish={id} /><span>{name}</span></button>)}</div>
        <div className="acct-field acct-toggle"><span className="acct-field-icon"><Contactless /></span><span><strong>{tr('Contactless symbol')}</strong><small>{tr('Show the tap-to-pay (RFID) mark on the card')}</small></span><Toggle checked={!!form.contactless} onChange={v => set({ contactless: v })} label={tr('Contactless symbol')} /></div>
      </>}
      {!cloudMode && <p className="acct-hint">{tr('Stored on this device only. Sign in to sync it to your MOVO account.')}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
    <div className="tx-bottom"><button type="submit" className="primary-button acct-save" disabled={busy || qrUploading || (!creditCard && !Number.isFinite(balance)) || !creditValid || (debitCard && !bankAccounts.some(account => account.id === form.linkedBankId))}>{busy ? tr('Saving…') : editing ? tr('Save changes') : tr('Add account')}</button></div>
  </form>}</Sheet>;
}
