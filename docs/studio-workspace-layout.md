# MorphFolio Studio workspace layout

## Layout contract

The owner workspace is intentionally organized as three distinct zones:

- **Left navigation:** persistent product navigation and account controls. Keep the top of the workspace uncluttered.
- **Main canvas:** the portfolio website preview is the primary work surface and gets the majority of the available width.
- **Right AI panel:** the AI brief, design conversation, generation progress, and refinement prompt live in a collapsible right-side panel. The owner can hide it to give the canvas more room and reopen it without losing the current page.

On mobile, the AI builder stays inline as the first full-width workspace section, followed by the website canvas. It is never a modal or slide-in popup. The owner may collapse it inline and reopen it from the canvas header. The left product navigation remains a separate mobile drawer.

## Visual system

Preserve MorphFolio's existing warm neutral surfaces, dark text, pink primary accent, border tokens, and light/dark theme behavior. New components should consume the existing CSS variables rather than introducing a second palette.

Use quiet borders, compact labels, clear typography hierarchy, and consistent button heights. Avoid decorative dashboard widgets, duplicate headers, dense top navigation, preset portfolio themes, and generic analytics-card layouts.

## Primary workflow

The default path is:

1. Describe the portfolio or provide a natural-language change request.
2. Generate or refine the website while showing durable stage progress.
3. Review the private canvas at desktop and mobile sizes.
4. Publish only after an explicit owner action.

Profile and content management remain available as optional, collapsible settings below the main Studio. They should not compete with the generation workflow.
