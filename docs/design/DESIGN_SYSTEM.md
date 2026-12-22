# Momentra Core

## Brand

Momentra is a premium, calm AI-powered personal memory and productivity companion.

> Capture anything. Remember everything. Act at the right time.

The product should combine warm, personal journaling with focused premium SaaS. It must not feel clinical, playful or generic.

## Tokens

| Purpose | Value |
| --- | --- |
| Primary | `#D6204E` |
| Primary hover | `#B91840` |
| Primary light / active tint | `#FDE8EE` |
| Background | `#FAF9FB` |
| Surface | `#FFFFFF` |
| Primary text | `#18181B` |
| Secondary text | `#71717A` |
| Border | `#E4E4E7` |
| Success | `#16A34A` |
| Warning | `#D97706` |
| Error | `#DC2626` |

Use the primary colour selectively for primary actions and active states. Semantic colour must never be the only indication of state.

## Typography and spacing

- Headings: Plus Jakarta Sans, semibold or bold.
- Body and controls: Inter.
- Display: 32px / 40px, bold.
- H1: 28px / 36px, bold; H2: 22px / 30px, semibold; H3: 18px / 26px, semibold.
- Body: 14–16px with 22–24px line height. Labels: 13–14px medium. Metadata: 12–13px.
- Use an 8px spacing grid. Use 16px mobile page padding and 24–32px desktop padding.
- Card corners: 12–16px. Inputs and buttons: 10–12px. Pills: full radius.
- Use minimal neutral shadows and 1px borders. Do not use gradients, glassmorphism, decorative illustrations or excessive ornament.

## Application shell

Desktop uses a collapsible left sidebar: 264px expanded and 72px compact. It contains the Momentra wordmark, Dashboard, Memories, Journal, Ask Momentra, People, Reminders, Calendar, a prominent Capture memory action, and Settings at the bottom.

The active navigation item uses the primary-light background with primary icon and text plus a restrained left indicator. The top bar contains global search, Capture memory, notifications and the profile menu.

On mobile, use compact top chrome and bottom navigation for Dashboard, Memories, Ask, Journal and More. Capture remains prominent. Content must intentionally reflow from two or three desktop columns to one mobile column.

## Components

- Buttons: primary solid, secondary outlined, ghost and destructive. Minimum 40px height, and 44px where mobile touch interaction applies.
- Inputs: a persistent label, helper/error text, 44px minimum height and visible primary focus state. Placeholder text is not a label.
- Cards: white surface, border, 12–16px radius and 16–24px internal padding.
- Memory cards: source/type icon, event or capture date, excerpt, people/tags, status and overflow menu. Voice memories include duration and transcription state.
- Journal cards: local date, optional reflection label, excerpt, linked-memory chips and edit action.
- AI conversation: user messages right aligned; assistant messages left aligned; citations are compact clickable chips. Streaming uses an unobtrusive status indicator.
- Voice controls: elapsed time, clear recording state, pause/stop/retry and permission/error explanation.
- People cards: avatar or initials fallback, name, relationship, next important date and concise context.
- Reminder cards: title, date/time/timezone, recurrence, linked memory, status and explicit edit/cancel/confirm actions.
- Calendar events: time, category icon and text label, title and relevant people/reminder context. Use an agenda-first mobile presentation.
- Dialogs: focused title, concise support text, keyboard-safe focus management and clear primary/secondary actions. External writes show the exact arguments before confirmation.
- Dropdowns: compact, grouped and keyboard accessible. They are never the sole route to a key action.

## States, accessibility and motion

Design and implement loading, processing, indexed, failed/retry, offline, empty, error, confirmation and success states consistently. Use geometry-matched skeletons for loading and clear next steps for empty/error states. Success feedback is a brief, non-blocking text-and-icon toast.

Meet WCAG AA contrast, show visible keyboard focus, use semantic headings/labels and announce asynchronous status changes. Respect reduced-motion preferences; transitions should be 150–200ms and only preserve state continuity. Confirm destructive and external actions.

## Content tone

Use realistic, personal sample content rather than placeholder prose, for example:

- “Maya’s graduation is on 18 May”
- “Voice note: Dad shared his masala chai recipe”
- “Weekly recap: You made progress on your portfolio and called Mom twice.”
- “Remind me to renew my passport next Thursday”
- “What did Priya say about the Bengaluru trip?”

Companion language is supportive and evidence-grounded, never clinical or diagnostic.

## Consistency rule

All future Momentra screens must reuse this palette, typography, navigation, density, elevation and component patterns. Do not independently redesign them without explicit approval.
