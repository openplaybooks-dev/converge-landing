# Converge landing diagrams

Inline SVG diagrams for the Converge landing site. Composed from
shape-semantic primitives that share a dark indigo palette confined
to the `.dg-root` subtree.

The cream body of the site (`#F6F4E9`) is the marketing surface; each
diagram is an embedded dark "viewport" (`#0B1120`) wrapped in a cream
`bg-bgElev` frame with a thick `border-borderStrong`. Color rules:

| Scope | Tokens |
|---|---|
| `.dg-root` SVG subtree | `--color-diagram-*`, `--color-indigo`, `--color-indigo-light`, `--color-violet`, `--color-cyan`, `--color-accent` (rose) |
| Body (cream) | `--color-bg`, `--color-bg-elev`, `--color-text`, `--color-text-muted`, `--color-border`, `--color-accent-warm` (terracotta, scoped to italic-emphasis + link hover + Highlight) |
| Data-viz captions outside diagrams | `--color-status-ok|delta|fail|live` |

Never use diagram-palette tokens in body content, and never use cream
body tokens inside `.dg-root`. The grep audits in the v4 plan enforce
this.

## Shape vocabulary

| Shape | Meaning | Primitive |
|---|---|---|
| Sharp rectangle | Data (task output, artifact, row) | `DataBox` |
| Round rectangle | Subsystem / logic (task body, check) | `LogicBox` |
| Rotated square (diamond) | Decision / branch point | `DecisionDiamond` |
| Elevated card with header | A Converge task | `TaskCard` (slot in local coords) |
| Indigo-washed container with header | A Converge playbook | `PlaybookContainer` (slot in local coords) |
| Bullet (flat left, rounded right) | Deliverable / goal state | `TargetBullet` |
| Dashed animated arrow with head | Causal flow (parent → child, body → check) | `FlowArrow` |
| Dashed static line, no head | Binding / identity (task → output) | `Connector` |

## Annotation props (orthogonal, on any shape)

| Prop | Values | Visual |
|---|---|---|
| `state` | `idle` (default), `new`, `updated`, `removed`, `changed` | Cyan / violet / accent-rose fills, applied via direct-child CSS combinator |
| `status` | `passing`, `running`, `failing` | Top-right badge (passing draws check on hover; running spins on hover; failing pulses). Suppressed when `state="removed"`. |
| `highlight` | `true` | Thick indigo border for the currently-discussed element |

`StatusBadge` is rendered automatically by `ShapeGroup` — never place
one directly unless authoring a new container primitive.

## File layout

```
src/components/diagrams/
├── README.md                  (this file)
├── primitives/
│   ├── ShapeGroup.astro       wrapper <g> + state/highlight class + badge
│   ├── DiagramFrame.astro     outer SVG + marker defs + dg-frame cream breath
│   ├── DataBox.astro          sharp rectangle
│   ├── LogicBox.astro         round rectangle + optional status + memoized
│   ├── TaskCard.astro         elevated card with indigo header
│   ├── PlaybookContainer.astro larger indigo-washed container
│   ├── TargetBullet.astro     bullet deliverable shape
│   ├── DecisionDiamond.astro  diamond branch / decision point
│   ├── FlowArrow.astro        dashed arrow, animated on hover
│   ├── Connector.astro        dashed static line, no head
│   └── StatusBadge.astro      internal — used by ShapeGroup
└── concepts/
    └── IncrementalEngine.astro the home-page centerpiece diagram
```

## CSS class catalog

Every selector lives in `src/styles/diagrams.css`. State rules use
the direct-child combinator (`.dg-state-X > .dg-box`) to prevent the
state from cascading into nested shapes.

- `.dg-frame` — cream outer wrapper around the SVG
- `.dg-root` — the `<svg>` itself; defines the dark surface
- `.dg-box` — common box class shared by DataBox / LogicBox / TaskCard / PlaybookContainer / TargetBullet rect
- `.dg-data-box`, `.dg-logic-box`, `.dg-task-card`, `.dg-playbook`, `.dg-bullet`, `.dg-decision` — per-shape root classes
- `.dg-tick`, `.dg-checkpoint`, `.dg-crash-cut` — timeline-track motif glyphs (CrashResume)
- `.dg-task-card-header`, `.dg-task-card-header-label` — TaskCard chrome
- `.dg-playbook-header`, `.dg-playbook-header-label` — PlaybookContainer chrome
- `.dg-flow-arrow`, `.dg-variant-cyan`, `.dg-variant-muted` — FlowArrow variants
- `.dg-connector` — Connector
- `.dg-state-new|updated|removed|changed` — state on the wrapping `<g>`
- `.dg-highlight` — thick indigo emphasis border
- `.dg-status-badge`, `.dg-status-glyph`, `.dg-status-dot`, `.dg-status-passing|running|failing` — status indicators
- `.dg-fo-label`, `.dg-fo-label-sm`, `.dg-fo-label-mono` — foreignObject label classes
- `.dg-memoized` — dashed outline on LogicBox

## Animations

All `dg-` animations are idle by default and active only on
`.dg-root:hover`:

- `dg-flow-drift` — FlowArrow stroke-dashoffset drift
- `dg-check-draw` — passing badge check draws in
- `dg-spin` — running badge rotates
- `dg-pulse-fail` — failing badge dot pulses
- `dg-delta-pulse` — state stroke-width pulse for new/updated/removed

Every animation has a `prefers-reduced-motion: reduce` override
at the bottom of `diagrams.css`.

## Embedding pattern

Inside a section component, import with the `@/` alias:

```astro
---
import IncrementalEngineDiagram from '@/components/diagrams/concepts/IncrementalEngine.astro';
---

<section>
  <h2>How a playbook converges</h2>
  <IncrementalEngineDiagram />
</section>
```

Inside an MDX blog post, the same pattern:

```mdx
import IncrementalEngineDiagram from '@/components/diagrams/concepts/IncrementalEngine.astro';

<IncrementalEngineDiagram />
```

## Authoring discipline

- **Shape carries meaning.** Pick by semantics, not aesthetics.
- **All labels via foreignObject.** Pass `label="..."` — the browser wraps. Never manual line splits.
- **Compose on `ShapeGroup`.** Never re-implement the wrapper `<g>` / state class / title / badge logic.
- **Absolute coords outside slots, local coords inside.** `TaskCard` and `PlaybookContainer` slot children with (0,0) at the container's top-left.
- **Derive container size from content.** `APP_W = sum(cols) + (n-1) * GAP + 2 * PAD`. Downstream siblings reference `APP.x + APP_W`.
- **No hardcoded hex.** Always go through `var(--color-*)`.
- **Status badge is top-RIGHT.** Pitfalls documented this; never re-litigated.

## Pitfalls

The skill's `references/pitfalls.md` documents the costly mistakes:
all-white fills (CSS var typo), faded rows (stale `dg-step`), label
overflow (manual line splitting instead of foreignObject), invisible
strokes (dark-on-dark contrast), cascading state classes (must use
`>` combinator), arrow vs connector mixups (FlowArrow has arrowhead,
Connector doesn't), and reporting complete without rendering. Read
the skill before adding the next diagram.
