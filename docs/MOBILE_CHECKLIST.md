# PACO Mobile Checklist

## UX-Completeness Checklist

Treat this as a pre-merge self-check before marking any screen or feature piece done.

- Any scrollable message/feed list autoscrolls to newest on mount and whenever a new item is added.
- Input bars and keyboards never cover content; screens with composers must use keyboard-aware layout such as `KeyboardAvoidingView`.
- Newest content must be visible without manual scrolling.
- Every state is rendered: loading, empty, error, and success.
- Error and state copy is localized.
- All user-facing strings are i18n'd in ES and EN from the first commit.
- Chat screens: the message list owns the viewport. Persistent chrome such as headers and context cards should use at most about 15% of screen height once conversation starts; context collapses to chips.
- Chat screens use message alignment to communicate speaker: user messages align right, assistant/system messages align left, and repeated speaker labels are avoided unless needed for accessibility.
- Chat scroll behavior is intentional: sending scrolls to bottom; receiving a long reply scrolls so the top of the new reply is visible for top-down reading.
- Pro-gated chat states must render a localized expired-trial/paywall state; do not collapse entitlement errors into a generic network failure.
- AI-proposed log actions must show pending, loading, success, dismissed, and error states; no health log is written without an explicit user tap.
- Ephemeral content such as celebrations, confirmations, and toasts never becomes permanent chrome. Today’s viewport belongs to the user’s data; commentary appears, lands, and dismisses. Show max one transient moment per session.
