// A provider login's session_id survives access-token rotation. Decode only
// to distinguish local UI generations; this is NOT authorization or signature
// verification. Protected requests still require the server's live-session RPC.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function sessionId(session) {
  try {
    const part=String(session?.access_token||'').split('.')[1];
    if(!part)return null;
    const claims=JSON.parse(atob(part.replace(/-/g,'+').replace(/_/g,'/')));
    return UUID.test(claims.session_id||'')?claims.session_id.toLowerCase():null;
  }catch{return null;}
}
export function sameProviderLogin(a,b) {
  if(!a&&!b)return true;
  if(!a?.user?.id||a.user.id!==b?.user?.id)return false;
  const left=sessionId(a),right=sessionId(b);
  if(left||right)return !!left&&left===right;
  // Unknown claims never certify a changed token as the same login.
  return !!a.access_token&&a.access_token===b.access_token;
}
