# Studio AI panel interaction

The right-side AI panel is open by default on desktop. The canvas header exposes a single toggle that collapses the panel and lets the website preview use the full workspace width. The same control reopens it without navigating away.

On mobile, the panel becomes a right-side drawer above the canvas. A dimmed backdrop and an explicit close control dismiss it; the canvas header toggle reopens it. The drawer must remain keyboard reachable, expose its expanded state, and become inert when closed.

Keep the AI brief, conversation, generation status, retry/cancel feedback, and prompt composer together in this panel. Do not move these controls into the global top navigation or the left product sidebar.

The authenticated workspace browser test covers desktop collapse/reopen, mobile drawer close/reopen, and opening the left navigation drawer before asserting its links.
