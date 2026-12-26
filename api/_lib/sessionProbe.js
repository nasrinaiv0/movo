'use strict';

// PostgREST receives the caller's bearer, even on routes which also need an
// admin client. setHeader is local to this builder. Never change shared headers.
module.exports = async function sessionProbe(client, token, owner) {
  const { data, error } = await client.rpc('movo_sync_pulse').setHeader('Authorization', 'Bearer ' + token);
  return error || data?.owner !== owner ? null : data;
};
