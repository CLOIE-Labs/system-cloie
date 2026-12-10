# DESIGN.md — System CLOIE

> **Status:** Approved unified light/dark design specification
> Light, Dark, and System are implemented on `main`; Dark/System selection is gated in primary Production behind the server-owned `CLOIE_APPEARANCE_ENABLED` release control (ADR 0010).
> **Reviewed against `main`:** 2026-09-11

## 1. Authority and Scope

This file defines System CLOIE's visual language, theme behavior, page patterns, components, responsive behavior, interaction, and accessibility. It applies to both light and dark themes.

| Subject                                                  | Source of truth                                             |
| -------------------------------------------------------- | ----------------------------------------------------------- |
| Visual and interaction behavior                          | `docs/design.md`                                            |
| Numerical design values                                  | `src/styles/tokens.css`                                     |
| Tailwind/shadcn mappings and type utilities              | `src/app/globals.css`                                       |
| Product workflows, architecture, execution, verification | `AGENTS.md`                                                 |
| Product requirements, domain terms, invariants           | GitHub issues, `CONTEXT-MAP.md`, feature `CONTEXT.md`, ADRs |
| Current behavior                                         | existing code and tests                                     |

Surface conflicts explicitly. This file does not define product scope, authorization, database behavior, or engineering workflow. UI work follows `AGENTS.md`; this file supplies only the visual contract.

**Keywords:** MUST/MUST NOT are binding; SHOULD/SHOULD NOT require a documented reason to deviate; MAY is optional.

---

## 2. Product Design Intent

- **Product:** institutional academic evaluation, learning-outcome monitoring, analytics, and reporting platform
- **Institution:** Assumption College of Davao
- **Administrative roles:** `SECRETARY`, `DEAN`, `PROGRAM_HEAD`, `FACULTY`
- **Respondent roles:** `STUDENT`, `ALUMNI`, `INDUSTRY_PARTNER`
- **Production identity:** accounts may hold distinct assigned roles; exactly one server-resolved role is active at a time
- **Character:** institutional, trustworthy, calm, precise, professional, orderly, analytical, restrained

### Experience Principles

1. **Clarity over decoration** — hierarchy, spacing, and restrained color establish structure.
2. **Role-aware UI** — users see only tools appropriate to their active role.
3. **Semantic tokens only** — components consume roles, not theme values.
4. **Legible status** — color is paired with text, icon, shape, or pattern.
5. **Adaptive by default** — meaning remains constant across themes and breakpoints.
6. **Accessibility by default** — contrast, focus, keyboard access, touch targets, and reduced motion are required.

---

## 3. Theme Architecture

### 4.1 Model and Status

System CLOIE has **Light**, **Dark**, and **System** appearance settings. Themes change resolved token values, not component structure, hierarchy, semantics, content, navigation, or responsive behavior.

> **Values adapt. Roles and meanings remain constant.**

| Appearance | Design   | Implementation on `main`                 |
| ---------- | -------- | ---------------------------------------- |
| Light      | Approved | Implemented                              |
| Dark       | Approved | Implemented, gated in primary Production |
| System     | Approved | Implemented, gated in primary Production |

In primary Production, Dark and System activate only when the server-only `CLOIE_APPEARANCE_ENABLED` release setting is exactly `"true"` (ADR 0010, `docs/runbooks/appearance-production-activation.md`). Development and the dedicated demo deployment render them directly.

### 4.2 Brand Roles

| Role                | Use                                         | Do not use as            |
| ------------------- | ------------------------------------------- | ------------------------ |
| Institutional navy  | formal ACD/report framing                   | routine action color     |
| Operational primary | CTA, links, active nav, selection, progress | status color             |
| ACD cyan accent     | analytics, categories, specialized accents  | default secondary action |
| Neutral secondary   | secondary actions, neutral controls         | brand accent             |
| Semantic colors     | success, warning, danger, information       | decoration/categories    |

**ACD cyan and neutral secondary actions are separate roles.**

### 4.3 Invariants

Unchanged across themes:

- typography, spacing, radii, sizes
- component anatomy and action hierarchy
- navigation, status meaning, copy
- responsive substitutions
- keyboard and screen-reader behavior

Theme-adaptive:

- surfaces, foregrounds, borders
- links, focus, selection
- semantic soft surfaces
- charts, overlays, logo containers

### 4.4 Appearance Selection

- Default new users to **System**.
- Explicit Light/Dark overrides the OS preference.
- Persist the choice and resolve it before first paint.
- Theme changes must not reset route, form, filter, scroll, or async state.
- Use text labels; do not rely on a sun/moon icon alone.
- Placement: the standalone appearance trigger belongs to page chrome — the app topbar on authenticated routes, and a quiet in-flow top row on public routes. It is positioned in flow, never overlaying page content, and it aligns with the surface's own content gutter (a dedicated `Settings → Appearance` route was removed during design-system implementation).

### 4.5 Logo Treatment

- Never recolor, invert, filter, crop, distort, or redraw official logos.
- System CLOIE is primary; the ACD seal is secondary.
- Light: use neutral surfaces and clear space.
- Dark: use a light brand-safe plate (`#FFFFFF` or `#F8FAFC`) with a subtle border.
- **The product mark's plate is circular, never rectangular.** The mark rides a white coin — `rounded-full` with a hairline `border-border` ring — in every surface: headers, sidebars, drawers, public entry pages, and the favicon/PWA icons. Size the coin from the outside (height-driven, e.g. `h-9`) and let the artwork keep the mark's native 442 × 500 aspect centered at ~78% of the plate. Use `CloieLogoMark` (`src/components/brand/cloie-logo-mark.tsx`) rather than hand-rolling the plate.
- Warm colors inside logos are not general UI tokens.
- Public entry logo pairs use equal 64 px coins on phones and 72 px coins from `sm`. The general homepage hero pair uses 80/96 px coins. Their ACD seal artwork uses 80/96/120 px and the System CLOIE artwork retains its native aspect at approximately 78% of the plate. Preserve each asset's native aspect ratio and center it without cropping. Both marks sit on white plates in either theme; this is the existing brand-safe color exception. The general landing header keeps its compact 36 px product coin; audience landing headers (`/entry/*`) present the prominent bold brand heading "System CLOIE" in the operational primary blue (`text-primary`, `text-2xl sm:text-3xl font-heading font-bold tracking-tight`) vertically anchoring the top bar without a duplicate logo coin, letting the hero brand lockup hold the official mark authority.
- **Audience landing hero logo lockup.** Audience landing routes (`/entry/student`, `/entry/staff`, `/entry/external`) lead their hero column with a paired 48/56 px coin lockup (ACD seal coin and System CLOIE coin) on brand-safe white plates with hairline borders, paired via a hairline divider with an institutional metadata label (`Assumption College of Davao · {scope}`). This establishes immediate institutional trust and platform identity upon arrival without competing with the audience heading or decision flow.
- Page headers must hold one visual row down to 320 px. Secondary chrome — the submark line, an in-page anchor link — is the first thing to drop as width narrows; never let the header wrap to two rows, because wrapped chrome consumes the first screen the visitor needs for content.
- The System CLOIE source mark is `assets/cloie-logo.svg`, served as `public/logos/cloie-logo.svg` with its native 442 × 500 aspect ratio.
- Run `pnpm brand:icons` after replacing the source mark. This requires ImageMagick and generates the public SVG copy, circular SVG tab icon, multi-size ICO fallback, 180 × 180 Apple touch icon, and 192/512 px PNG install icons. Icon artwork retains its colors on the circular white plate at ~78% of the tile; the maskable variant keeps the full mark inside the central 80% safe circle. The generator accepts root-attribute reordering, validates the expected viewBox, and completes every conversion before publishing files. A differently sized source mark requires updating the UI dimensions and generator contract together.

---

## 4. Semantic Token System

### 5.1 Ownership and Layers

- `tokens.css` owns numerical values — this file defines roles and usage, never competing hex values.
- `globals.css` maps values to Tailwind/shadcn semantics.
- Components MUST use semantic classes such as `bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `ring-ring`, and `bg-primary`.

Token layers:

1. **Brand reference:** ACD navy, ACD cyan, bright cyan, System blue
2. **Semantic UI:** background, card, muted, input, popover, border, foreground, primary, secondary, accent, link, ring, selected
3. **Status/visualization:** success, warning, danger, information, chart 1–5

### 5.2 Surface and Text Roles

Each role resolves per theme in `tokens.css`; the pairing across themes is part of the token contract:

background, card, surface-alternate, surface-muted, surface-hover, input, popover, scrim, border, border-strong, text-primary, text-secondary, text-muted, text-disabled, primary, link, focus-ring, selected-background/foreground, secondary-background/hover.

### 5.3 Brand Families

#### Institutional navy

Formal report and institutional framing only — never routine actions, ordinary cards, or decoration.

#### Operational primary

CTAs, links, active navigation, selection, progress. Hover/active deepen within the same family; soft/selected uses the family's tinted surface. Never a status color.

#### ACD cyan accent

Category badges, analytics accents, chart 2, and one separately named specialized action. It is not the default `secondary` button and not a second primary.

#### Neutral secondary action

Secondary buttons and neutral controls. Remains neutral in both themes; distinct from ACD cyan.

### 5.4 Status Tokens

| Status      | Meaning             | Usage                                                                              |
| ----------- | ------------------- | ---------------------------------------------------------------------------------- |
| Success     | completed, valid    | confirmation without replacing selection                                           |
| Warning     | attention required  | soft surfaces for alerts and badges                                                |
| Danger      | error, destructive  | soft danger for routine controls; filled reserved for confirmed destructive action |
| Information | neutral information | indigo; separate from links, focus, primary, and cyan                              |

Use soft surfaces for alerts and badges. Every status pairs color with text, icon, shape, or pattern.

### 5.5 Data Visualization

Five categorical chart series (`--chart-1` … `--chart-5`), theme-resolved in `tokens.css`.

- Chart colors are categorical, not semantic, except where server-computed attainment classification applies. The Program Head Courses tab's mean-by-course comparison charts take the canonical CQI colors when `CLOIE_OUTCOME_MEAN_V1` classification validates the frozen scale (ADR 0041), with the `AttainmentLegend` and dashed 3.50 benchmark line; unclassified rows render muted. Stakeholder, instrument, rating-distribution, ILO evidence, and comparable-period charts keep categorical colors; their legends name the categories, not attainment.
- Classified CILO and PO means use the canonical CQI colors: `--color-success` for Meets Benchmark, `--color-warning` for Needs Attention, and `--color-danger` for Below Benchmark. Badges and chart fills share this mapping. Outcome evidence with no classification uses `--text-muted`, never a failure color. ILO evidence is not classified.
- CILO and PO interpretation guides show all five bands from ADR 0037, exact inclusive/exclusive mean bounds, the three color meanings, unclassified states, and the proposed-policy caveat. Classification uses full precision before display rounding.
- Draw the neutral dashed 3.50 benchmark only where server-computed outcome classifications validate the frozen scale. A numeric five-point range or PO code alone does not authorize it.
- Word-cloud size represents mention count; categorical word colors do not represent tone or attainment. State this beside the visualization.
- Use visible legends, direct labels where practical, and marker/line/pattern distinction beyond five categories.
- Provide a text summary of the key insight.
- No glow, decorative chart animation, or additional chart library.

### 5.6 Semantic Mappings

- `primary`: operational primary
- `secondary`: neutral secondary action
- `accent`: neutral/contextual hover, not ACD cyan by default
- `brand-accent`: ACD cyan
- `ring`: dedicated focus ring
- `information`: indigo status
- `muted`: neutral surface/foreground
- `destructive`: danger
- `chart-*`: theme-resolved categorical palette
- `sidebar-*`: semantic navigation roles

---

## 5. Visual Foundations

### 6.1 Typography

- **Manrope 600/700:** display, headings, titles
- **Inter 400/500/600:** body, labels, controls
- **`tabular-nums`:** KPIs, percentages, counts, aligned table data

| Group   | Utilities                              |
| ------- | -------------------------------------- |
| Display | `.text-display-lg`, `.text-display-md` |
| Heading | `.text-heading-xl`, `lg`, `md`         |
| Title   | `.text-title-lg`, `md`, `sm`           |
| Body    | `.text-body-lg`, `md`, `sm`            |
| Label   | `.text-label-lg`, `md`, `sm`           |
| Caption | `.text-caption`                        |

Exact sizes live in `globals.css`. The display steps are registered as Tailwind utilities, because a plain class rule emits no responsive variant and `lg:text-display-lg` must resolve. Registration puts them in the utilities layer, so a `font-*` or `leading-*` utility on the same element wins and replaces the step's own value — see the rule below.

- Use token utilities, not ad hoc type scales.
- Compose one token step per element for size, line height, and weight. A `font-*` or `leading-*` utility beside a step replaces that step's own value rather than adjusting it, and inherited call sites must be re-checked when the step's registration changes. The suites assert size and spacing, not weight, so a stray `font-*` can change rendered weight without failing a test.
- The heading steps remain plain class rules, so a heading step must not be given a responsive variant; the variant would emit no rule and the element would silently keep its base step at every width.
- Body copy stays at least `0.875rem`; no text below `0.75rem`.
- Decision text (KPI labels, status, nav labels, auth constraints, action links, chart axes) targets at least `0.875rem` as surfaces migrate; `0.75rem` (`text-label-sm`, `text-caption`) is reserved for tertiary metadata, timestamps, and non-decision annotations. New surfaces MUST meet the target; existing 12px decision text is queued for the typeset pass. The General Education Coordinator dashboard has completed it: KPI values use `.text-heading-xl`, KPI labels and details use `.text-body-sm`, and list-item titles use `.text-title-md`. `DashboardQuickActions` takes `typography="comfortable"` to opt into the same row scale; its default `compact` scale is unchanged until the other dashboards migrate.
- Headings use primary foreground, not cyan decoration.
- Legal content uses `.legal-prose`.

#### Program Head page hierarchy

- Page titles use one semantic `h1` with `.text-heading-xl`, Manrope 700 at 28 px with a 36 px line height. Use the same token on desktop and mobile; long titles wrap rather than shrink or truncate. Response-review titles and respondent names also wrap unbroken tokens within the content width.
- Major sections use `h2` with `.text-heading-lg`, 20 px with a 26 px line height. Subsections use `h3` with `.text-heading-md`; compact card titles use `.text-title-md`.
- Supporting page descriptions use `.text-body-sm`; paragraphs and evidence retain the appropriate body token. Do not rely on heading-like `div` elements to convey section structure.
- Useful breadcrumbs sit directly below the H1, before descriptive copy. Omit single-item trails that only repeat the page title.
- The selected-program control owns persistent program scope. Do not repeat a program-scope banner or full program name in each page description. The Dashboard uses the title "Dashboard" and a wrapping neutral badge for the program name, keeping program identity separate from the page title.
- Single-program accounts retain a compact scope control. Its accessible name includes the full program identity, and keyboard or touch activation reveals the wrapping code and name without offering a switch action.

### 6.2 Spacing, Layout, and Density

- 4/8 px rhythm; prefer `gap-*` over `space-*`.
- Standard component gap: 16 px; section gap: 24 px.
- Admin pages: medium density; respondent/onboarding: low density.
- Dashboard stakeholder progress rows use a full-width bar beneath their label/count line. Every bar has the same available width so differing assignment-count lengths cannot distort visual comparisons.
- Standard desktop controls are 40 px tall; compact table/toolbar controls are 32 px. Density comes from grouping and spacing, not undersized primary actions.
- Large actions use a 48 px minimum height, 16 px labels, and wrapping for long copy. Audience landing hero sign-in CTAs use `size: "lg"` (48 px minimum height, 16 px labels, bold touch target) to match the prominent display heading and provide immediate thumb/click affordance. Secondary companion actions (such as "Create an account") use full button variants (`outline` or `ghost`) at matching 48 px height rather than text link buttons. Public entry inputs, selects, and grouped controls match operational heights through `entry-controls`; input text stays 16 px to avoid mobile browser zoom.
- An audience landing hero has one primary action and at most one secondary action. Below `sm` they stack as full-width blocks; from `sm` up they form a horizontal button group, primary first.
- `pointer-coarse:` resolves `(any-pointer: coarse)` so touch-capable hybrid devices also receive ≥44 × 44 px targets. Large actions remain at least 48 px. Viewport width alone does not identify an input method.

| Context         | Layout                                              |
| --------------- | --------------------------------------------------- |
| Operational app | existing `AppShell`, `max-w-[1600px]`, `p-4 sm:p-6` |
| Public/landing  | `max-w-7xl`                                         |
| Legal/prose     | `max-w-3xl`                                         |
| Focused form    | `max-w-2xl`                                         |
| KPI grid        | 1 / 2 / 4 columns                                   |
| Forms/wizards   | single column by default                            |

Reuse `app-shell.tsx`, `sidebar.tsx`, `topbar.tsx`, `mobile-nav.tsx`, and `mobile-sidebar-drawer.tsx`.

### 6.3 Radius, Borders, and Elevation

- Radius: 2 / 4 / 8 / 12 / 16 / 24 px.
- Inputs/lists: `rounded-lg`; cards/dialogs: `rounded-xl`; portal/hero: `rounded-2xl`.
- Normal cards use border/ring and minimal shadow.
- Strong elevation is overlay-only.
- Dark mode uses luminance and borders before shadow.
- Decorative blur is prohibited; backdrop blur is limited to overlays or approved landing chrome.

### 6.4 Iconography

Use `lucide-react` only, normally 16–24 px, with one outline stroke. Icon-only controls need an accessible name and adequate hit area. No emoji or additional icon library.

---

## 6. Page-Type Patterns

| Page type             | Density     | Structure                      | Emphasize                    | Avoid                  |
| --------------------- | ----------- | ------------------------------ | ---------------------------- | ---------------------- |
| Landing / portal      | low         | brand header, scoped paths     | trust, one clear path        | admin density          |
| Auth / onboarding     | low         | focused centered form          | minimal distraction          | app chrome             |
| Operational dashboard | medium      | shell, KPIs, tools, tables     | scanability                  | hero styling           |
| Respondent flow       | low         | single-column wizard           | progress, mobile comfort     | sidebars/admin actions |
| Analytics             | medium-high | filters, KPIs, charts          | comparison, direct labels    | decorative charts      |
| Reports               | medium      | formal header, filters, export | evidence, legibility         | promotional styling    |
| Legal                 | low         | narrow prose                   | readability                  | extra controls         |
| Settings              | medium      | grouped forms                  | clear persistent preferences | analytics density      |

Theme selection must not change the page pattern.

### Program Head dashboard

- The landing page answers evaluation-cycle status and what needs attention. Detailed source means, exact evidence counts, and interactive word clouds stay in Analytics; identified answers stay in Responses.
- A single headline band contains Response completion, Respondents, and Active evaluations. Use three columns on desktop and compact horizontal rows on mobile. Labels use sentence case and the 14 px decision-text floor; numbers use tabular figures. Links have visible navigation affordances and keyboard focus.
- Program Outcomes shows one evidence source at a time, compact mean bars, and text attainment or unclassified labels. Each row links to its filtered Analytics outcome. Keep the full interpretation guide behind a disclosure rather than showing every band above the rows.
- Needs attention combines deployment rules into one row per deployment and groups missing PO ratings by source. Show five rows before disclosure. The note text names the condition, so status is never color-only.
- Written feedback shows answer/respondent counts and twelve redacted term chips. The dashboard does not repeat the sidebar/header destinations in a Quick actions card or add calculation popovers to each metric.

### Respondent dashboards

- Student, Alumni, and Industry Partner dashboards lead with the available task: a saved draft's Resume action, or pending evaluations when no draft exists. Do not add a welcome hero above the task.
- Keep useful student academic context beneath the page title. Account identity and role remain in application navigation; do not repeat a greeting or portal description.
- Status summaries use three compact tiles in one responsive row. Pending excludes saved drafts; In Progress counts saved, unsubmitted drafts; Completed counts submitted responses.
- Available status tiles are real links to the role's evaluations route with `tab=pending`, `tab=in-progress`, or `tab=submitted`. Show a navigation arrow, hover treatment, and keyboard focus. During deferred student enrollment, render noninteractive counts because evaluations redirect to the dashboard.
- Evaluation tabs honor valid URL selections, default unknown values to Pending, preserve unrelated query parameters, and support browser Back and Forward. Narrow tab rows scroll within their own container rather than widening the page.
- Resume progress on dashboards and evaluation lists describes answers saved, not submission completion. A fully answered draft remains explicitly unsubmitted until the respondent submits it.
- Pending evaluations are ordered by earliest deadline, with undated evaluations last. Long evaluation titles and academic context wrap; mobile actions span the available width and retain a 44 px minimum target.
- Loading placeholders follow the compact title, task, and summary structure. Empty states distinguish work waiting to be started from drafts that remain available to resume.

### Document Titles (browser tab)

- Every route sets its document title via `buildPageTitle` (`src/lib/page-title.ts`); the root template appends `| System CLOIE`, so titles never hand-type the brand.
- Order is `{Page} | {Role}` (e.g. `Dashboard | Program Head`); omit the role only on unique public pages (e.g. `Respondent Portal`). The landing route uses the default `System CLOIE — Assumption College of Davao`.
- The tab page segment matches the on-page H1. Separators are always `|`; never em dashes, hyphens, or `title.absolute`.

### System States

- **Empty:** icon, title, explanation, recovery CTA
- **Loading:** structural skeleton; local spinner for small actions
- **Error:** cause, impact, recovery
- **Offline:** connection state, available capability, retry/status
- **Unauthorized:** reason and safe return path
- **No data:** distinguish absence from loading/failure

The installable PWA shell exists. Offline data caching and mutation queues remain out of scope unless ADR 0006 is reopened.

---

## 7. Shared Components

### 8.1 Required States

| State    | Requirement                                                           |
| -------- | --------------------------------------------------------------------- |
| Default  | canonical semantic tokens                                             |
| Hover    | subtle color/surface change                                           |
| Focus    | visible `ring-ring`                                                   |
| Pressed  | optional 1 px translation                                             |
| Selected | semantic surface plus accessible state                                |
| Disabled | noninteractive but readable; opacity unified at 60% across primitives |
| Loading  | preserve width; spinner and/or label                                  |
| Error    | adjacent semantic message                                             |
| Success  | confirmation without replacing selection                              |

### 8.2 Buttons

Variants:

- `default` — primary
- `secondary` — neutral secondary
- `outline`, `ghost`, `link`
- `destructive`
- `brand-accent` — specialized cyan
- existing icon sizes

Rules:

- `secondary` remains neutral in both themes.
- `brand-accent` is intentional, not a second primary.
- Routine destructive controls use soft danger; filled danger is confirmation-only.
- Async actions disable duplicate submission and show loading.
- Keep existing size names in `button.tsx`: `xs` = 24 px, `sm` = 32 px, `default` = 40 px, `lg` = at least 48 px; icon sizes follow the same ladder. Use `sm` for compact row actions, `default` for operational and public entry actions, and `lg` for onboarding continuation and submission.
- Choose the shared size variant instead of overriding button height at each call site. Preserve intentional 44 px respondent and navigation targets.
- Whole-card navigation remains a single link. Its visual action may reuse `buttonVariants`; never nest a button or another link inside the card link.
- Upward navigation uses `BackLink` (`src/components/ui/back-link.tsx`): ghost `sm`, `-ml-2`, muted-to-foreground, `ArrowLeft` leading. `href` for plain leaves, `onClick` only for a leave guard. Label `Back to {ParentList}` in Title Case. Public entry uses `BackLink size="default"` to match its other controls, including a 16 px arrow. Other callers keep the compact default. Step controls (`Previous`, `Back to editing`) and error-recovery CTAs are not upward navigation and keep their own variants.

### 8.3 Form Controls

- Reuse existing Base UI/shadcn input, textarea, select, checkbox, radio, switch, label, helper, and error components.
- Every field has a visible label; errors/helper text appear beside the field.
- Checked controls use primary, not semantic success.
- Switch states: off = muted track with foreground knob; on = primary track with primary-foreground knob. Knob/track and track/page boundaries hold ≥3:1 in both themes.
- Dark fields use the semantic input surface and dedicated ring.
- Continue using `customZodResolver`.
- No placeholder-only labels.
- Select and combobox option rows use a 40 px minimum height on desktop and 44 px on touch-capable devices, with wrapping labels and room for the selection indicator. Long options grow rather than clipping.
- Selection popups match their trigger width within the available viewport and scroll when space is limited. Selects open outside the trigger by default, rather than aligning the selected row over it; Base UI may flip the popup to keep it visible.
- Compact select triggers use `size="sm"`, not page-level height overrides. Popup search inputs retain the standard 40 px control height and 44 px touch floor.

### 8.4 Navigation

Navigation is centralized in `src/lib/constants/navigation.ts`.

- Administrative roles use mobile hamburger/drawer.
- Student, alumni, and industry partner use bottom navigation.
- Dean uses tablet icon rail and large-screen sidebar.
- The large-screen sidebar collapses to an icon rail on the operator's request, the same rail the
  Dean gets on tablet. The choice is remembered in a first-party cookie, so the server renders the
  remembered state on the first paint. In the rail every destination keeps its accessible name and
  names itself in a tooltip; the brand mark is the expand affordance, because a 64px rail has no
  room for a second control beside it. The Dean rail between md and lg is width-driven, so it
  shows neither the wordmark nor the control below lg.
- The fold is one authored moment. The rail width and the content gutter that clears it move on a
  single shared timing from `FOLD_MOTION` (`src/components/layout/sidebar-fold.ts`) so the page can
  never tear away from the rail mid-fold; honor reduced motion by removing the transition. Rail
  destinations, including the Dean's width-driven md–lg rail and the footer identity, name
  themselves with the design-system `Tooltip` — never a native `title`.
- One provider at the root of `src/components/layout/sidebar.tsx` owns the delay for every sidebar
  tooltip, at every rail width and for every role. The delay is zero: a rail destination has no
  visible name, so its label appears on the same frame as the pointer instead of making the operator
  wait. Sharing the provider also puts every rail tooltip in one delay group, so moving between rows
  hands the label straight over, without animation and without a tooltip that outlives the row the
  pointer has already left. Where there is no hover — the Dean's md–lg tablet rail, and keyboard
  navigation — the label arrives on focus instead.
- Sidebar tooltips pass `instant`, which keeps the arrival off the shared `Tooltip` entrance
  animation and leaves only the departure. A rail label is something the operator asked for by
  arriving; fading it in spends the first frames unreadable, which reads as lag rather than as
  polish. Zero delay with a fade is still a delay.
- The Dean tablet rail uses the compact footer too: hide the expanded name/email block and make the avatar keyboard-focusable so its identity tooltip is available without hover.
- **A rail cannot indent.** The md–lg rail and the operator-folded rail are both 64px, which is room for an icon and its 44px target and nothing else; an indented child plus its connector pushes the destination past the rail edge and clips it. Both rails therefore lay a section's destinations flush and separate sections with a hairline rule (`RAIL_DIVIDER`); only the expanded sidebar keeps the indented connector (`EXPANDED_INDENT`).
- **A rail that scrolls says so.** Any destination list taller than its rail fades the edge that still holds destinations — at every rail width and for every role. The fade is pointer-transparent and appears only on an edge with content below or above it, so a destination past the fold is never simply invisible.
- Ctrl/⌘ + B toggles the desktop sidebar; the control is also reachable by keyboard and announces
  its state with `aria-expanded` on the navigation it controls.
- Sidebar row rendering shares the collapsed tooltip and label fold. Primary destinations own their badge display; Dean destinations and groups keep the tablet rail rules. Role and active-destination resolution remain in the sidebar.
- Active states use selected/primary tokens.
- Theme does not change route grouping or navigation priority.
- Dark navigation uses light logo plates.
- A destination on another origin opens beside the page — `target="_blank" rel="noopener noreferrer"` — so the visitor keeps their place, including a half-finished evaluation or form; same-origin destinations keep normal navigation. The Help Center links (audience landing header/footer and the in-app page Help link) carry this contract.
- Do not add per-page navigation or expose dev/demo switching in production.

### 8.5 Cards

Canonical: standard, KPI, chart, portal choice, formal institutional.

- Normal cards use neutral surfaces.
- Cyan is a small accent, category, or marker—not a decorative full-card fill.
- Navy is limited to formal institutional/report content.
- Portal cards may use slightly stronger hover elevation.
- Numeric values use tabular figures.
- Card edges carry grouping: `border-default` deepens until the border reads against both card and page in both themes; `border-strong` holds ≥3:1 on card surfaces where it marks control boundaries.
- Primary-tint chips (`bg-primary/10`) pair with `text-link`, never `text-primary`. Muted chips keep `text-muted-foreground`; the retuned muted tokens clear AA on muted fills in both themes. Every tint pairing is verified, not inherited from the card.

### 8.6 Tables and Lists

- Use semantic header, hover, selected, and expanded states.
- **Column labels sit in a distinct header band.** `TableHeader` supplies it through `--table-header-bg` / `--table-header-fg` / `--table-header-border`; the band is 14.1:1 against its label text and 1.27:1 against the row beneath it (1.2:1 in dark), and its rule clears 3:1 against both. Call sites must not re-shade the header; the primitive owns the band, and it suppresses the row hover so the band never reads as an actionable row.
- Column labels are 12 px semibold uppercase at `tracking-wider`; the heading row is 44 px so a sort control and a filter control can share the cell at their own minimum target height.
- **Filters live in the column they narrow.** A filterable column carries a funnel button beside its label; choosing a value applies it immediately and returns the list to page one. There is no Apply button and no filter form. Free-text search spans columns, so it belongs to the table's toolbar instead of any one heading.
- A column that carries more than one meaning (Class = year level + section, Target = major + year level) opens one popover with each meaning labelled.
- A facet with no matching column lives in the toolbar beside the search, with its own removable chip. Never invent a column to host a filter.
- Applied filters appear as removable chips under the toolbar, and their values also mark the funnel that owns them. A facet whose value is the list's own default (the active Academic Period, for example) is not an applied filter and earns no chip.
- The scrollable region is named from the table's `label` prop. It is deliberately not derived from `aria-label`, because a chart card already publishes its own labelled region and its exact-value table is that region's accessible alternative; naming the table's container after it would announce the same landmark twice. A table that is its own landmark sets `label`; a table inside a labelled chart region leaves it unset and keeps the neutral container name.
- Contain wide tables in `overflow-x-auto`.
- Cells that carry free text wrap (`whitespace-normal`) rather than forcing the table wider than its container; a required row control (for example a "View Response" link) must stay fully visible inside the container at every supported width, never clipped behind the table's own scroll.
- Course catalogs use the shared `TableCell` vertical-centering default for desktop course codes. Only mobile stacked code and course details override it with `max-md:align-top`.
- Use `aria-sort`; keyboard-enable clickable rows.
- Status badges require text.
- Avoid zebra striping unless clearly needed.

### 8.7 Tabs, Badges, and Progress

- Supported tabs: pill and line.
- Honor the 44 px touch target on coarse pointers: horizontal lists grow to fit and triggers floor at `min-h-11`; desktop density is unchanged.
- Primary marks active tabs and progress. The active line tab pairs the selected foreground with a primary underline on a transparent surface.
- One recipe owns tab geometry: `src/components/ui/tabs-styles.ts`. Surfaces never patch tab size, gap, padding, or indicator at the callsite.
- A line row scrolls its own overflow rather than the page; its underline sits outside the trigger box inside reserved row padding.
- Choose the tab contract by what the view does: panel switchers render `Tabs` with `TabsContent` (`role="tab"`); view switchers that navigate render `ViewTabs`, a labelled `nav` of links that reuses the same recipe and marks the active view with `aria-current="page"`.
- Cyan badges are categorical; semantic badges indicate status. Primary-tint chips use link text (see §8.5).
- Program Outcome classification badges (`POClassificationBadge`) consume dedicated categorical roles: Common to all Schools (ACD Cyan categorical accent `--classification-common-*`), Core (Indigo discipline foundation `--classification-core-*`), Professional (Purple specialized practice `--classification-professional-*`), and Institution-specific (Rose mission tint `--classification-institution-*`). They provide ≥7:1 WCAG AAA contrast in both Light and Dark themes and avoid green/amber/red status tokens to eliminate CQI attainment status confusion.
- Read-only CILO manifestation badges (`ManifestationBadge`) consume dedicated categorical roles: Learning (Teal `--manifestation-learning-*`), Practice (Blue `--manifestation-practice-*`), and Opportunity (Fuchsia `--manifestation-opportunity-*`), each labeled with its word and letter and at ≥7:1 contrast in both themes. A missing manifestation reads **Unmapped** and takes the warning status role with a dashed outline and icon, because it is a readiness gap rather than a category.
- Progress includes a text/count/percentage.
- Structure remains identical across themes.

### 8.8 Feedback, Loading, and Overlays

- Reuse `showToast` and root `ToastProvider`; do not add another toast system.
- Approved kinds: success, warning, error/danger, information.
- Use route skeletons, local spinners, actionable empty states, and adjacent `role="alert"` errors.
- Loading stays perceivable under reduced motion: spinner pairs a pulse fallback with text or skeleton context.
- Route boundaries pair the skeleton with `RouteProgress` (`src/components/ui/route-progress.tsx`), an indeterminate top bar so a slow load reads as alive rather than frozen. It animates transform only and falls back to a static partial fill under `prefers-reduced-motion`.
- Use the shared `Spinner` and the `Button` `loading` prop for every pending state. Do not hand-roll `Loader2`, `animate-spin`, or a custom spin in a feature component.
- Preserve current URL-toast consumption and cleanup; toasts are dismissible with a keyboard- and touch-operable control.
- Use Dialog on desktop and Drawer on mobile where established.
- Overlays stay inside the viewport: the body scrolls its own overflow and the header and action row stay pinned, so a long body (for example an expanded column guide) never pushes the actions off screen.
- Use `AlertDialog` for destructive confirmation; use `ResponsiveAlertDialog` (`src/components/ui/responsive-alert-dialog.tsx`) when the same confirmation must also be a Drawer on mobile. Both shells keep the AlertDialog contract: an explicit choice is the only way out, with no close button.
- Never use the browser's native `window.confirm` for a confirmation the product owns. It cannot be styled, cannot be themed, cannot be reached by the app's focus or contrast rules, and on mobile it stacks over the app with platform chrome. Reserve `beforeunload` for refresh and browser close, where the platform gives a page no styled alternative.
- Overlays use semantic surface, border, and scrim tokens; strong shadows are overlay-only.

### 8.9 Data Visualization

- Render tooltips through the shared themed `ChartTooltip`; do not restyle per chart.
- Use Recharts; do not add another chart library.
- New/reworked charts should use shared shadcn-style wrappers when available.
- Prepare and authorize data on the server; keep chart client boundaries narrow.
- Use `--chart-*`, legends, tooltips, tabular values, low-contrast grids, and text summaries.
- Axis ticks and legend text resolve through `fill-muted-foreground` on the recharts 3.x class names (`.recharts-cartesian-axis-tick-value`, `.recharts-legend-item-text`); every categorical chart keeps pattern/marker/line distinction plus direct labels and an exact-values table or summary so categories survive color-vision deficiency.
- Export may be offered for data-heavy views.
- Qualitative word clouds are single-series magnitude encodings: words may cycle
  the approved `--chart-1…5` tokens as solid fills (every token clears 4.5:1 on
  the card surface), but pattern hatching stays out of text glyphs. Pair the
  cloud with a bounded, sticky-header "Ranked" exact-values table inside the
  same fixed-height frame; opening exact values must never change page height.
  An exact-values percentage whose denominator depends on a display control is
  forbidden; exact counts only.

---

## 8. Module-Specific Rules

| Module                               | Emphasis                       | Required pattern                                                  |
| ------------------------------------ | ------------------------------ | ----------------------------------------------------------------- |
| Auth / sessions                      | focused public form            | never expose dev/demo auth in primary production                  |
| Academic calendar / structure        | managed records/forms          | existing shells; Dialog → Drawer where established                |
| Course assignments                   | dense roster/membership tables | domain `CONTEXT.md`, existing page shell and constraints          |
| Outcomes / instruments / evaluations | authoring/deployment           | progressive disclosure, explicit status, destructive confirmation |
| Responses                            | guided low-density flow        | `wizard-shell.tsx`, visible progress, mobile-first                |
| Analytics                            | KPIs, filters, charts          | theme chart tokens, legends, summaries, export                    |
| Reports                              | formal evidence/export         | limited institutional navy                                        |
| Dean PWA                             | stable installable shell       | offline data remains deferred by ADR 0006                         |
| Navigation                           | role-filtered structure        | edit central constants only                                       |

### 9.1 Instrument template builder actions

- Long instrument template builders keep document actions visible while users edit sections and questions.
- Desktop and tablet use a sticky page header below the application top bar.
- Mobile uses the same action toolbar as a fixed bottom bar with safe-area padding and at least 44 px touch targets.
- The builder reserves enough bottom space that the mobile toolbar never covers fields or section controls.
- The toolbar states `No pending changes`, `Unsaved changes`, `Saving...`, `Saved`, or `Save failed`; status never depends on color alone.
- Draft persistence uses `Save draft`. A separate `Continue to publish` action saves successfully before it enters the publication workflow.
- Management builders that do not publish use `Save template`. Institutional baseline copies use `Create program copy`.
- Back and internal navigation warn before they discard unsaved instrument template changes. Refresh and browser close use the native unsaved-change warning.
- Save remains in the builder and preserves the user's editing position. Success uses the shared toast and the toolbar status, not a modal.

### 9.2 Unsaved-changes guard

- Surfaces with unsaved work use `useUnsavedChangesGuard` (`src/hooks/use-unsaved-changes-guard.ts`) and render their own confirmation. Do not call `window.confirm`.
- The guard cancels same-origin link clicks and cancels same-document history traversals through the Navigation API's cancelable `navigate` event. `popstate` alone cannot hold a route: the App Router binds its own `popstate` handler ahead of any effect, so on a Back traversal the route re-renders and React detaches a `popstate`-based guard before it can prompt — the edit is then discarded with no confirmation at all. Browsers without the Navigation API — and WebKit, where cancelling a `navigate` traversal desynchronizes the engine's history cursor on repeated Back — fall back to a held same-URL history entry ahead of `popstate`.
- Traversals that leave the document (a cross-document previous entry, refresh, or browser close) keep the platform's native `beforeunload` warning; a page cannot restyle that prompt.
- A confirmed departure calls the guard's `allowDeparture` before navigating, so the departure the user approved is never re-questioned.

### 9.3 Course alignment workspace

- The desktop defines the mapping through the CILO-by-target matrix; mobile renders the same cells as one card per CILO. Both drive one draft, so a change made at either viewport is the change that saves.
- Phones pin `Discard changes` and `Review N changes` to the bottom edge as a two-column toolbar with safe-area padding and 44 px targets, because the CILO cards run far past the fold. From `md` up the actions return to the flow, right-aligned under the matrix.
- The workspace reserves the toolbar's height so the last CILO card is never covered and the page never scrolls horizontally.
- Discarding through the button and discarding by leaving name their different consequences: `Keep mapping` / `Discard draft` stays in the editor, while `Keep editing` / `Discard and leave` continues to the intercepted destination.

---

## 9. Responsive Behavior

Tailwind defaults: `sm` 640, `md` 768, `lg` 1024, `xl` 1280.

- **Desktop:** expanded navigation (collapsible to an icon rail per operator), full chart/table
  density, multi-column cards, dialogs.
- **Tablet:** Dean icon rail (width-driven, no toggle), two-column cards, reduced chart density.
- **Mobile:** respondent bottom nav; admin hamburger/drawer; single-column forms; contained horizontal tables; `pb-safe`; touch targets per §5.2.

Appearance must not alter breakpoints, density, information hierarchy, navigation mode, or responsive substitution.

---

## 10. Interaction and Motion

- Hover: color, opacity, or surface change; never the only discovery method.
- Focus: visible on every surface; never remove the ring.
- Press: optional 1 px translation.
- Async: preserve width, prevent duplicates, communicate loading and result.
- Motion: 150–300 ms; prefer opacity/transform over layout dimensions. The sidebar fold is the
  bounded exception: its width and the page gutter transition together at 300 ms (§8.4).
- No decorative loops or blocked input; honor reduced motion.
- Resolve theme before first paint; avoid long page fades and flashes.

---

## 11. Accessibility

- Normal text: ≥4.5:1 contrast.
- Large text and meaningful non-text boundaries: ≥3:1 where applicable.
- Adjacent dark surfaces need visible luminance/border separation.
- Disabled text is nonessential and never the sole carrier of meaning; it still clears ≥3:1 on its surface.
- Tinted-surface pairings (primary washes, muted fills, soft status) each carry their own verified ink — never the card ink by inheritance.
- All controls are keyboard-operable with logical, visible focus.
- Overlays trap and restore focus appropriately.
- Never communicate status or chart series by color alone.
- Errors state cause and recovery.
- Touch targets meet the §6.2 minimum and do not rely on hover.
- Charts use legends, labels, marker/line distinction, tooltips, and text summaries.
- Honor `prefers-reduced-motion`; loading remains understandable without animation.

---

## 12. Content and Copy

- Professional, institutional, direct.
- CTAs are imperative and role-specific.
- Use exact domain terminology from the relevant context.
- Empty states explain what happened and the next action.
- Errors provide cause and fix.
- Place helper copy beside complex inputs.
- Avoid technical jargon in respondent flows.

---

## 13. Allowed, Forbidden, and Exceptions

### Allowed

- semantic/shadcn token classes
- `cva`, `cn()`, Base UI, `data-slot`
- Lucide icons and token type utilities
- existing loading and toast systems
- Dialog → Drawer responsive adaptation
- Light / Dark / System control
- root-level theme token overrides
- brand-safe logo plates

### Forbidden

- raw hex in components
- component-local theme palettes or raw-color `dark:` overrides
- different component structure by theme
- gold as a general UI family
- cyan as default secondary action
- recolored/inverted logos
- pure-black, neon, glow, glassmorphism, decorative gradients
- Radix or another icon/chart/toast library
- emoji icons
- per-page navigation
- placeholder-only labels or color-only status
- decorative chart animation
- arbitrary z-index or ad hoc type scales

Existing semantic `dark:` selectors may remain only when resolving semantic variables/opacity, not an independent raw palette.

### Exceptions

Exceptions must be documented, scoped, and tokenized when reusable. Institutional navy on formal report cards is the canonical example; ordinary cards do not qualify. Raw-color exceptions are allowlisted in `src/features/design-system/data/raw-color-allowlist.ts`.

---

## 14. Visual References

Store companion boards at:

- `docs/assets/system-cloie-design-system-light.png`
- `docs/assets/system-cloie-design-system-dark.png`

The boards illustrate appearance. This file defines normative meaning and behavior. `tokens.css` remains authoritative for numerical values.

> **One design system. Two resolved themes. One semantic implementation contract.**
