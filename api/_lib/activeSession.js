'use strict';

const sessionProbe = require('./sessionProbe');
const denied = () => ({ data: null, error: { code: 'invalid_session' } });

// Keep Supabase Auth's server verification. Also check the live provider row
// before the application uses a privileged client or calls an external service.
// A provider outage never authorizes work and never exposes its response.
module.exports = async function activeSession(client, token) {
  if (!token || typeof token !== 'string' || /[\r\n]/.test(token)) return denied();
  try {
    const verified = await client.auth.getUser(token);
    const id = verified?.data?.user?.id;
    if (verified?.error || !id) return denied();
    const pulse = await sessionProbe(client, token, id);
    if (pulse?.owner !== id || !/^[a-f0-9]{64}$/.test(pulse.session)) return denied();
    return { ...verified, sessionHandle: pulse.session };
  } catch {
    throw new Error('session_service_unavailable');
  }
};
