# Momentra design handoff

This directory is the versioned visual handoff for Momentra. It supplements the product and frontend architecture documents; it does not change the confirmed technology stack or application architecture.

## Source and ownership

- Stitch project: `projects/14455803897966047579`
- Design system: `Momentra Core`
- Design-system asset: `assets/4322966092742371573`
- Visibility: private

Use the project only through an authenticated Stitch connection. Do not expose its generated download URLs, which are access-controlled and can expire.

## Instructions for Codex Cloud

Before implementing a UI module, read [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) and the relevant entry in [SCREEN_EXPORTS.md](SCREEN_EXPORTS.md). When Stitch is connected, retrieve the listed screen assets from the project for the visual reference.

Treat the design system as the single visual source of truth. Keep the palette, typography, application shell, component styling, spacing, elevation and responsive behavior consistent. The generated HTML is visual/structural reference only; production code must still conform to the confirmed React, TypeScript, Tailwind CSS and shadcn/ui direction once implementation is authorized.

## Scope

The design system defines the public landing page and the reusable shell and interaction patterns for the Phase 1 routes documented in `docs/09_FRONTEND_ARCHITECTURE.md`: Login, Dashboard, Memories, Journal, Ask, People, Reminders, Calendar and Settings. It also defines the capture, proposal-confirmation, loading, empty, error and success states these routes need.

## Export status

Stitch keeps generated files behind authenticated, access-controlled endpoints. The repository contains the durable written design contract and stable Stitch asset identifiers. `SCREEN_EXPORTS.md` records the confirmed generated asset identifiers so an authenticated Codex Cloud session can retrieve the exact visual exports. Do not claim a binary export is vendored unless the PNG/HTML file is actually added under this directory.
