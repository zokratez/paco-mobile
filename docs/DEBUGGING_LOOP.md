# Debugging Loop

Use these as standing rules for PACO Mobile debugging.

- On any failed external call: instrument and read the real error, do not guess. Make at most one hypothesis fix, then get logs.
- Every external call logs `[tag]` URL plus session-bool before `fetch`, and `[tag] status N` after the response.
- "No request reached server" means investigate app-side first: stale bundle, wrong URL, missing auth/session, or handler not firing.
- Base-URL, env, and provider changes need a full rebuild, not Cmd+R.
- Anthropic `messages` arrays must start with role `"user"`.
- Vercel Preview has Deployment Protection; mobile must hit the PRODUCTION alias unless a bypass token is explicitly configured for testing.
