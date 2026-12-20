// One lease for the currently hydrated identity. A completed write is a
// reason to recheck the server marker, never a source of financial records.
let lease=null;

export function observeCloudChanges(wake){
  const listener={wake};
  lease=listener;
  return ()=>{if(lease===listener)lease=null;};
}

const MUTATIONS=/^\/(?:[^/]+|rpc\/(?:record_\w+|create_loan_atomic|update_bill_occurrence|allocate_\w+|release_\w+|reverse_allocation_event|delete_all_transactions_with_reversals|restore_transaction_links|apply_movo_\w+))$/;

export function observeSupabaseFetch(serviceUrl,request=(...args)=>fetch(...args)){
  const root=serviceUrl.replace(/\/+$/,'')+'/rest/v1';
  return async(input,options)=>{
    const started=lease;
    const response=await request(input,options);
    if(!started||started!==lease)return response;
    // Restrict events to MOVO's configured PostgREST endpoint. Never copy
    // headers, query strings, tokens, request bodies or responses to observers.
    const url=typeof input==='string'?input:input?.url||input?.href||'';
    if(!url.startsWith(root+'/'))return response;
    const path=url.slice(root.length).split(/[?#]/,1)[0];
    const method=(options?.method||input?.method||'GET').toUpperCase();
    if(path!=='/rpc/movo_sync_pulse'&&
        (response.status===401||(response.ok&&/^(POST|PATCH|PUT|DELETE)$/.test(method)&&MUTATIONS.test(path)))){
      // Revalidate through the session probe. A transient expired token alone
      // does not prove the provider revoked this device.
      try{started.wake();}catch{/* A notification failure cannot fail a committed mutation. */}
    }
    return response;
  };
}
