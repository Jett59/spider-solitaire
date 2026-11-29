# Accessibility is a release requirement

Preserve accessibility on every change. Treat keyboard and screen-reader play as core game functionality, equal to the visual experience. Do not remove or weaken accessible behaviour to simplify an implementation or improve appearance.

Before finishing any change:

- Assess its accessibility impact, including indirect effects from layout, animation, timing, responsive styles, and hidden elements. For changes with no accessibility impact, state why; do not claim checks that were not run.
- For affected UI, verify keyboard operation, meaningful accessible names and descriptions, logical focus order, visible focus, and focus restoration. Never leave focus on a removed or hidden element or introduce a keyboard trap.
- Preserve card and column descriptions, selection state, move and error announcements, completed-run counts, and persistent win/loss announcements. Keep live messages useful without repeating them on animation frames.
- Keep every essential action available without a pointer, sound, or visual animation. Full-screen mode, automatic reveals, Undo, and animation skipping must remain accessible. Visually removing controls or messages must not remove necessary accessible equivalents.
- Respect reduced-motion preferences. Check affected desktop and phone layouts for clipping, obscured controls, readable contrast, and usable targets. Do not rely on colour alone to communicate state.
- Run relevant accessibility regression checks after implementation. For game interaction, layout, toolbar, or animation changes, check card selection and movement, arrow navigation, cancel, deal/error feedback, Undo, full-screen entry/exit, animation skipping, and end-of-game feedback as applicable. Inspect the browser accessibility tree and live regions as well as keyboard behaviour.
- Add or update meaningful regression coverage for accessibility bugs and changed interaction contracts. Run the relevant existing checks. Fix regressions before declaring the work complete.
- Report what was actually verified and any remaining limitation. Browser accessibility-tree and keyboard checks do not constitute a VoiceOver or other screen-reader speech test; explicitly distinguish them. If required verification is unavailable, disclose that gap rather than claiming accessibility is assured.

Apply this requirement to future refactors and visual polish as well as new features. Preserve these instructions when updating this file.
