// Query parameters that identify *which job* a page is about (Greenhouse embeds,
// LinkedIn, generic careers sites). Kept in the log key; every other parameter
// (tracking, source, utm_*) is dropped.
const JOB_ID_PARAMS = ['gh_jid', 'currentjobid', 'jobid', 'job_id', 'jid', 'req', 'reqid', 'requisitionid', 'postingid', 'jobreqid'];
// Elsewhere "token" can be an invite / magic-link secret: never keep it in the log.
const GREENHOUSE_HOST = /(^|\.)greenhouse\.io$/;

/**
 * Page key for the duplicate-application log: origin + path, plus any
 * job-identifying query parameter; no tracking params, no hash.
 */
export function pageKey(url: string): string {
  try {
    const u = new URL(url);
    const keep = [...u.searchParams.entries()]
      .filter(([k, v]) => v && (JOB_ID_PARAMS.includes(k.toLowerCase()) || (k.toLowerCase() === 'token' && GREENHOUSE_HOST.test(u.hostname))))
      .map(([k, v]) => `${k}=${v}`)
      .sort();
    return (u.origin + u.pathname).replace(/\/+$/, '') + (keep.length ? '?' + keep.join('&') : '');
  } catch {
    return String(url).split(/[?#]/)[0].replace(/\/+$/, '');
  }
}
