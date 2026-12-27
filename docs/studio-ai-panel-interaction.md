# Studio AI panel interaction

The right-side AI panel is open by default on desktop. The canvas header exposes a single toggle that collapses the panel and lets the website preview use the full workspace width. The same control reopens it without navigating away.

On mobile, the AI builder is an inline, full-width section above the canvas, not a drawer or modal. Its close control collapses the section in document flow; the canvas header toggle reopens it inline. No backdrop or fixed positioning is used. A collapsed panel is hidden from interaction and accessibility navigation.

Keep the AI brief, conversation, generation status, retry/cancel feedback, and prompt composer together in this panel. Do not move these controls into the global top navigation or the left product sidebar.

The authenticated workspace browser test covers desktop collapse/reopen, mobile inline collapse/reopen and ordering above the canvas, and opening the separate left navigation drawer before asserting its links.
