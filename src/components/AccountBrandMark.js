import React from 'react';
import Icon from './Icon';
import BrandLogo from './BrandLogo';
import { cardNetworkLogoUrl, institutionLogoCandidates } from '../lib/institutions';

/** Approved Google favicon/official-site logos only; never infer a domain from arbitrary account text. */
export default function AccountBrandMark({ account, size = 44 }) {
  const issuer = String(account?.institution_name || account?.name || '');
  const candidates = institutionLogoCandidates(issuer, { size: 128 });
  const network = account?.cardNetwork || account?.brand || '';
  const isCard = account?.account_type === 'card';
  const visa = isCard && /^visa$/i.test(network);
  const networkFallback = isCard && !visa ? cardNetworkLogoUrl(network) : '';
  const sources = [...candidates, networkFallback].filter(Boolean);
  return <span className="wallet-brand-mark" style={{ '--wallet-brand-mark-size': size + 'px' }} aria-hidden="true">
    <BrandLogo
      src={sources[0]}
      fallbackSrcs={sources.slice(1)}
      size={Math.round(size * .73)}
      className="wallet-brand-mark-image"
      fallback={visa ? <span className="visa-word">VISA</span> : <Icon name={isCard ? 'card' : account?.account_type === 'e_wallet' ? 'wallet' : 'bank'} size={22} />}
    />
  </span>;
}
