export const RECIPIENT = 'gwc2780@gmail.com';
export const SUBJECT = 'Garcar free diagnostic request';
const industries = new Set(['Contractor', 'Real estate', 'Other business']);
const workflows = new Set(['Inquiry routing', 'Callback ownership', 'After-hours acknowledgment', 'Follow-up tracking', 'Other workflow']);
export function composeInquiry({business, industry, workflow, details = '', cameFrom = ''}) {
  const name = String(business ?? '').trim();
  const context = String(details ?? '').trim();
  if (!name || name.length > 120 || !industries.has(industry) || !workflows.has(workflow) || context.length > 400) {
    throw new Error('Please complete the required fields within their limits.');
  }
  const lines = ['Hello Garcar Enterprise,', '', 'I would like to request a free initial workflow diagnostic.', 'Business: ' + name, 'Industry: ' + industry, 'Workflow: ' + workflow, 'Additional context: ' + (context || 'Not provided'), '', 'Please contact me to discuss scope and next steps.'];
  // A line from /came-from.mjs names the ad or tagged link behind this visit; anything else is ignored.
  if (typeof cameFrom === 'string' && /^Came from: [^\r\n]{1,200}$/.test(cameFrom)) lines.push('', cameFrom);
  const message = lines.join('\n');
  return {message, href: 'mailto:' + RECIPIENT + '?subject=' + encodeURIComponent(SUBJECT) + '&body=' + encodeURIComponent(message)};
}

if (typeof document !== 'undefined') {
  const form = document.getElementById('diagnostic-request');
  if (form) {
    const byId = id => document.getElementById(id);
    const output = byId('draft-output');
    const draft = byId('draft-text');
    const status = byId('status');
    // Editing a field invalidates the displayed draft, avoiding stale submissions.
    form.addEventListener('input', () => {
      output.hidden = true;
      draft.value = '';
      status.textContent = '';
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      try {
        const fields = Object.fromEntries(['business','industry','workflow','details'].map(id => [id, byId(id).value]));
        const result = composeInquiry({...fields, cameFrom: globalThis.garcarCameFrom});
        draft.value = result.message;
        byId('open-email').href = result.href;
        output.hidden = false;
        status.textContent = 'Draft ready. Nothing has been sent.';
        draft.focus();
      } catch (error) {
        byId('business').focus();
        draft.value = '';
        output.hidden = true;
        // Use native validation UI for a whitespace-only name.
        byId('business').setCustomValidity(error.message);
        byId('business').reportValidity();
      }
    });
    byId('business').addEventListener('input', () => byId('business').setCustomValidity(''));
    byId('copy-draft').addEventListener('click', async () => {
      if (!draft.value || output.hidden) return;
      try {
        await navigator.clipboard.writeText(draft.value);
        status.textContent = 'Message copied. Paste it into your email app and send when ready.';
      } catch {
        draft.focus();
        draft.select();
        status.textContent = 'Select and copy the highlighted message manually.';
      }
    });
  }
}
