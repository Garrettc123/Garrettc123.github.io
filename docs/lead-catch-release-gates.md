# Lead Catch — customer release gates

The public demo is an example, not confirmation that a customer installation is live.

## Acceptance and payment sequence

1. Free review: identify the customer form, authorized recipient, approved reply copy, hours and escalation contact. Obtain permission before touching the customer workflow.
2. Configure only the agreed acknowledgement and alert. Do not send unrelated marketing or use real customer information for testing.
3. With the customer's approval, run a controlled request with designated test addresses. Verify receipt of both emails, routing, timestamps and approved wording. Save redacted evidence, not raw personal data.
4. Validate failure behavior, repeated submissions and rollback; confirm the customer can disable the integration. Do not infer backend acceptance from an opaque browser response.
5. Customer accepts the agreed behavior in writing. Only then present the existing $497 pay-after-it-works checkout. No test charge or self-payment in live mode.
6. Verify payment and payout status separately using the provider. Never count a demo, checkout visit, authorization or unpaid invoice as settled revenue.

## Release blockers

- Public client-side webhook URL is not an authentication boundary. Before production reuse, put an authorized server-side intake in front of the workflow, keep provider credentials server-side, enforce request-size and rate limits, validate inputs, deduplicate requests, and return a reliable acceptance identifier.
- An accepted request is not an email delivery receipt. Use provider delivery evidence or recipient confirmation.
- Confirm retention, data-processing terms and permitted recipient addresses with the customer.
- No additional hosting, paid services, credential changes or production rollout without authorization.
