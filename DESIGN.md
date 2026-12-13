---
name: NaN
description: Portfolio of Fernando Abad López. The home is a night factory hall where a crane and a production line play the work as live physics; inner pages read as a node editor.
colors:
  network-ground: '#e3e6e9'
  node-body: '#f1f3f4'
  netbox-grey: '#d8dce0'
  ink: '#101214'
  ink-quiet: '#4a5057'
  wire-grey: '#8a9096'
  hairline: '#c3c8ce'
  chartreuse-signal: '#c6f432'
  viewer-ground: '#101214'
  viewer-ink: '#e3e6e9'
  viewer-ink-quiet: '#9aa2aa'
  viewer-hairline: '#262a2e'
typography:
  display:
    fontFamily: 'Martian Grotesk, ui-sans-serif, system-ui, sans-serif'
    fontSize: 'clamp(2.1rem, 5.6vw, 5.25rem)'
    fontWeight: 850
    lineHeight: 0.95
    letterSpacing: '-0.035em'
    fontVariation: 'font-stretch 138%'
  headline:
    fontFamily: 'Martian Grotesk, ui-sans-serif, system-ui, sans-serif'
    fontSize: 'clamp(2rem, 4.6vw, 3.9rem)'
    fontWeight: 820
    lineHeight: 1.02
    letterSpacing: '-0.03em'
    fontVariation: 'font-stretch 118%'
  title:
    fontFamily: 'Martian Grotesk, ui-sans-serif, system-ui, sans-serif'
    fontSize: 'clamp(1.375rem, 2.2vw, 1.75rem)'
    fontWeight: 760
    lineHeight: 1.2
    letterSpacing: '-0.02em'
    fontVariation: 'font-stretch 110%'
  subtitle:
    fontFamily: 'Martian Grotesk, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.125rem'
    fontWeight: 650
    lineHeight: 1.3
  node-title:
    fontFamily: 'Martian Grotesk, ui-sans-serif, system-ui, sans-serif'
    fontSize: '0.9375rem'
    fontWeight: 560
    lineHeight: 1.3
  body:
    fontFamily: 'Martian Grotesk, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.0625rem'
    fontWeight: 400
    lineHeight: 1.7
  brand:
    fontFamily: 'Martian Grotesk, ui-sans-serif, system-ui, sans-serif'
    fontSize: '1.125rem'
    fontWeight: 900
    letterSpacing: '-0.02em'
    fontVariation: 'font-stretch 160%'
  label:
    fontFamily: 'Martian Mono, ui-monospace, SFMono-Regular, Menlo, monospace'
    fontSize: '0.75rem'
    fontWeight: 500
    lineHeight: 1.5
  label-small:
    fontFamily: 'Martian Mono, ui-monospace, SFMono-Regular, Menlo, monospace'
    fontSize: '0.6875rem'
    fontWeight: 400
    lineHeight: 1.5
    fontFeature: 'tnum'
rounded:
  base: '4px'
  inset: '3px'
spacing:
  hair: '1px'
  xs: '0.375rem'
  sm: '0.625rem'
  md: '1rem'
  lg: '1.5rem'
  xl: '2.5rem'
  gutter: 'clamp(1rem, 3vw, 2.5rem)'
  shell: '90rem'
  measure: '68ch'
  nav-height: '3.5rem'
components:
  node:
    backgroundColor: '{colors.node-body}'
    textColor: '{colors.ink}'
    rounded: '{rounded.base}'
    typography: '{typography.node-title}'
  node-head:
    typography: '{typography.label}'
    padding: '0.3rem 0.5rem'
  node-head-active:
    backgroundColor: '{colors.chartreuse-signal}'
    textColor: '{colors.ink}'
  netbox:
    backgroundColor: '{colors.netbox-grey}'
    rounded: '{rounded.base}'
    padding: '0.625rem 0.625rem 1rem 1.75rem'
  viewer-frame:
    backgroundColor: '{colors.viewer-ground}'
    textColor: '{colors.viewer-ink}'
    rounded: '{rounded.base}'
  stack-token:
    backgroundColor: '{colors.node-body}'
    textColor: '{colors.ink-quiet}'
    typography: '{typography.label-small}'
    rounded: '{rounded.base}'
    padding: '0.125rem 0.4rem'
  lang-switch-current:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.network-ground}'
    typography: '{typography.label-small}'
    padding: '0.2rem 0.5rem'
  lang-switch-option-hover:
    backgroundColor: '{colors.netbox-grey}'
    textColor: '{colors.ink}'
  code-block:
    backgroundColor: '{colors.viewer-ground}'
    textColor: '{colors.viewer-ink}'
    rounded: '{rounded.base}'
    padding: '1.125rem 1.25rem'
---

# Design System: NaN

## Overview

**Creative North Star: "The Night Shift"**

The home is a factory hall at night, drawn live in a canvas. Scrolling switches the lights on, a crane lifts the letters N, a, N off a heap on the floor and sets them on a plinth (each load swings as a heavy pendulum), and an idea rides a conveyor and stops at one station per project, which each works on it: a rough lump of clay is lit, polished smooth, marked up for motion capture and shaped into a small world. Each station runs its own small simulation and has something to touch while the idea waits: a bulb driven past the bloom threshold, an XPBD curtain to pull with either solver, a target for a FABRIK arm with a camera for a hand, a terrain model on a turntable. On the way to each station one imperative line names what the visitor is about to do there. The line ends at the contact card in a lit frame, then a playable game. Motion demonstrates physics; it never decorates.

Experiments, GPU and About are further halls of the same factory at night (see Halls). Case studies share the night tokens, softened for long reading (a lifted ground, off-white ink, a lighter weight), with a Night/Paper switch by the project's parameters that turns the page to the light tokens and is remembered across case studies; they keep the node-editor language in their structure: the work is laid out like a compositing or procedural node graph (Houdini, Nuke), and each case study is a node named by its slug. The ground is the night Ground; node bodies are a shade lighter, and anything rendered or computed (videos, code) sits inside a viewer frame. Diagrams are drawn in the night tokens (the bloom pipeline's output node is the one light node), and the IK plots, original white charts, are shown inverted with their hues turned back so the series keep their colours. The page reads as a working tool, not a showcase. Status is printed inside the nodes as text, never pinned on as a badge.

Density is medium. Nodes are compact, with a mono header strip and a proportional title, and case studies open into a long read at a fixed measure. The type does the expressive work: Martian Grotesk set wide and very heavy for names and titles, regular for reading. Martian Mono is kept for identifiers, parameters, figure labels and code. Surfaces are flat. Structure comes from 1px hairlines, tonal steps between ground, box and node, and one signal colour that marks what is active.

Every page is on the night theme (`data-theme="night"`): a near-black hall where light comes from lamps. Case studies add `data-reading`, and Paper (`data-paper`) switches them to the light ground with dark viewer frames. The system rejects the name-hero-over-project-card-grid layout and the neon developer portfolio where colour is decoration.

**Key Characteristics:**

- Cool grey tonal layering (ground, netbox, node body) with hairline rules and no shadows on inner pages. The contact card lifted out of its sleeve and the lit night home are the exceptions.
- One chartreuse signal for the active path: the ball on the line, the current station on the home rail, the current rail section, and text selection.
- Wide, heavy Martian Grotesk for display. Martian Mono only for things a tool would print.
- A single 4px corner radius on every surface. Ports and rail markers are square 7px nodes.
- Dark viewer frames hold everything rendered: canvas, video, code.
- Motion is simulation: springs with mass, stiffness and damping, pendulums, cloth, never easing for its own sake.

## Colors

A near-monochrome, cool grey instrument palette with one high-voltage chartreuse signal.

### Primary

- **Chartreuse Signal** (chartreuse-signal): Marks the active path only. On the home it is the ball, the conveyor LEDs, the hazard stripes and the current station on the rail; it also marks the game's paddle and serve. Elsewhere it fills the current section marker in the case-study rail and backs the text selection. It never fills a large area and is never used for text on the grey ground.

### Neutral

- **Network Ground** (network-ground): The page background, sticky header and `theme-color`. It is also the text colour on ink surfaces.
- **Node Body** (node-body): Node, parameter pane, stack token, path bar, inline code and unpressed switch backgrounds, plus port fills.
- **Netbox Grey** (netbox-grey): The recessed box that groups nodes by domain, and the hover fill for language options.
- **Ink** (ink): Primary text, node hover borders, port outlines, the current language and the focus ring.
- **Ink Quiet** (ink-quiet): Secondary text, including role line, taglines, parameter labels, footer, rail links, figure bars and stack tokens.
- **Wire Grey** (wire-grey): Bus lanes, the rail spine, path separators, list markers, resting link underlines and the scrollbar thumb.
- **Hairline** (hairline): Every 1px rule and border on the light ground. It also draws the hatching lines on pending media, the border of its in-progress plate and the gutter lines of the mode switch.
- **Viewer Ground** (viewer-ground): The inside of dark frames: figure boxes, code blocks. It shares ink's value but is a separate role, so frames can be retuned without touching text.
- **Viewer Ink** / **Viewer Ink Quiet** (viewer-ink, viewer-ink-quiet): Readouts and labels inside dark frames.
- **Viewer Hairline** (viewer-hairline): Rules inside dark frames.

### Night (home, Experiments, GPU)

The factory pages override the neutral tokens: ground #08090b, panel #121418, ink #e9ebe6, ink quiet #9aa2aa, wire #5d646b, rule #24272b, and `theme-color` #08090b. The hall itself is lit in the canvas: Lambert shading from the lamps with inverse-square falloff and a Reinhard-style tone map.

### Named Rules

**The One Signal Rule.** Chartreuse means "this is the live path". If an element isn't active, selected or current, it doesn't get chartreuse.

**The Rendered-Goes-Dark Rule.** Anything computed or rendered (canvas, video, image, code) sits on the viewer ground. UI chrome never does.

## Typography

**Display Font:** Martian Grotesk (variable, wght 100–1000, wdth 75–200; fallback ui-sans-serif, system-ui)
**Body Font:** Martian Grotesk
**Label/Mono Font:** Martian Mono (variable, wght 100–800, wdth 75–112.5; fallback ui-monospace, SFMono-Regular, Menlo)

**Character:** Martian is a single superfamily with one voice at two widths. The grotesk is stretched wide and set very heavy for anything that names something, and runs at normal width for reading. The mono is the voice of the tool.

### Hierarchy

- **Brand** (900, 1.125rem, stretch 160%): The NaN mark in the header and the output node's name.
- **Display** (heavy, wide, tight leading): The home name over the dark hall, and the game title.
- **Headline** (820, clamp 2–3.9rem, stretch 118%, max 17em): Case study and page titles.
- **Title** (760, clamp 1.375–1.75rem, stretch 110%): Prose h2 and the contact heading.
- **Subtitle** (650, 1.125rem): Prose h3.
- **Node Title** (560, 0.9375rem, 1.3): Node titles. The output node's title steps up to 1.0625rem.
- **Body** (400, 1.0625rem, line-height 1.7, 68ch measure): Case-study prose. Taglines and the role line use proportional clamps between 1.0625rem and 1.375rem in Ink Quiet.
- **Label** (Mono 500, 0.75rem): Node names, netbox labels, parameter names and labels, and the path bar (lowercase).
- **Label Small** (Mono, 0.6875rem, tabular numbers where numeric): Stack tokens, switch buttons, viewer bands, figure bars and the language switch (uppercase).

### Named Rules

**The Tool Prints In Mono Rule.** Mono is for things a node editor would print: slugs, parameters, readouts, figure numbers, code. Sentences use the grotesk.

**The Width Is Weight Rule.** Hierarchy climbs by weight and stretch together. The larger the role, the wider and heavier it gets (110% → 118% → 138% → 160% for the mark).

## Layout

The page sits in a centred shell (90rem max) with a fluid gutter (clamp 1–2.5rem). A 3.5rem sticky header carries a hairline underneath. On inner pages a mono path bar in Node Body runs under the header. Spacing moves in small steps: 0.625rem inside nodes and lists, 1rem to 1.5rem between blocks, and 2.5rem+ between sections, with vertical padding in clamps.

**Home factory.** A 1550svh scroll track with a sticky full-screen stage that starts under the transparent header. The name sits bottom-left with the role, one line of availability in Ink, and two mono links (Contact, CV PDF); hero text carries a soft dark shadow so it reads over a lamp or a hazard stripe. A rail of stations (NaN, the four projects, Contact, Game) along the bottom. Each part of the rail is a stretch of scroll: a station's part starts halfway between its stop and the one before, when the idea is already on its way, so the stop sits near its middle, and the stop itself, where the station can be played with, is a thicker 4px band in Ink (55% once passed or ahead). The rail is a nav of buttons: a part jumps to its stop (the idea, crane and camera snap there for a few frames instead of racing down the line); Game scrolls to the board. The current part fills chartreuse along its 2px track as the page scrolls, so the pace reads even when the camera slows at a stop. The hall rails fill the same way. Captions (800, stretch 125%, up to 4.75rem) sit top-left on the way to each station, only once the idea is nearer to it than to the station before, and leave when its card rises, so they never cover a station. At the end the contact card rises in a dark frame on the right (centred on phones), sized to the height left between header and rail so it never scrolls. The ball eases into each station and waits there for a stretch of scroll (5% of the track); meanwhile the camera leaves the tracking shot for the station's own frontal pose and its card rises on the right with the station's controls. The lens stays shifted left for the whole run so the station is clear of the card.

- **Below 480px:** The nav splits into two rows (mark and language switch on top, links below at full width). Parameter lists stack each label above its value.
- **Below 760px:** The name moves to the top and the crane is framed low beneath it. Cards dock full width above the rail without their video (the station is the picture there; the capture waits in the case study): tag, the whole title, the controls, then the whole hint. The card is at most half the stage; past that it scrolls inside itself. At a stop the camera pulls back and the station rides in the band between the header and the card. The renderer caps device pixel ratio at 1.5, uses fewer glyph layers, cloth substeps and sparks, and a single bloom pass.
- **768px and up:** Figure pairs go two-up.
- **1180px and up:** The case study gains a sticky 13.5rem section rail beside the body.

**Game.** Under the factory, with a visually hidden heading, a board capped at 62rem and at the screen's height (so the paddle is always in view). Phones get a 4:5 portrait board.

**Case study.** The body is a two-track grid: prose at `min(68ch, 100%)` plus trailing space, capped at 64rem. Figures, code blocks and full-width elements span both tracks. Figure boxes use 16:9 for hero figures and 4:3 for inline and gallery figures.

**Halls.** Experiments and GPU are a 100svh sticky stage on a tall scroll track (600svh and 900svh). An opening wide shot, then one stop per entry; the card docks bottom right (full width above the rail on phones) and a rail of short names runs along the bottom. Each page ends in a lit doorway, a huge link to the next hall. Without script the stage is a plain list of the cards.

**Contact everywhere.** The nav ends with Contact, a page of its own: the title, then "Let's talk" on the floor (one sentence, the email large, mono links to LinkedIn, GitHub and the CV) and the contact card on a bench under its work lamp, as About used to hold it; its footer drops the call. Every page ends on the footer's "Let's talk": a heavy wide heading, one sentence of what I am looking for, the email in full and mono links to LinkedIn, GitHub and the CV PDF (`/cv/fernando-abad-lopez-cv-{lang}.pdf`), so nothing needs a click to read. The card's actions add the CV, and the home's contact frame repeats the email and LinkedIn under the card.

**About.** The night hall's last bay, on the Ground. Beside the text from 960px (below it on phones), a facts list on a hairline: mono labels in Wire Grey over Ink Quiet (now, stack, languages, availability). The title is set like a hall's (800, stretch 125%, up to 6.5rem). The text runs on the floor to the left at a 60ch measure: the first paragraph in Ink at a larger size, the rest in Ink Quiet. The contact card's bench (Contact page) has its own work lamp: a bright bar with a soft beam falling onto the card and a pool of light on the floor, no box. The lamp comes on with two false starts when the page opens (none under reduced motion). Side by side from 960px, the bench raised to the title; stacked below it.

## Elevation & Depth

The system is flat, with no box-shadows anywhere. Depth comes from three tonal layers: Network Ground, the recessed Netbox Grey box, and the lighter Node Body raised inside it. Edges are 1px hairlines, and dark viewer frames punch through the page for rendered content. Hover darkens a node's border to ink instead of lifting it.

### Named Rules

**The Hairline, Not Shadow Rule.** Separate with a 1px Hairline or a tonal step, never with a shadow. Hover and focus change stroke colour, never elevation.

**The Object Exception.** The contact card is a physical object in 3D, not UI chrome. When it is lifted out of its sleeve it casts a soft shadow (ink at 55%, 14px blur, up to 0.3 opacity, offset down and right) on whatever is beneath it.

**The Night Exception.** The home hall is lit, so its depth is real light and occlusion in the canvas. Its glass project cards blur what is behind them, and the game board throws a faint chartreuse glow on the floor below it, like a lit screen. Case studies and About stay flat: no blur, no glow.

## Shapes

One gentle radius (4px) covers nodes, boxes, frames, panes, tokens, the switch and the language control. Inline code uses 3px, and the node header and hatched pending body inset theirs by 1px so they sit flush inside their parent. Ports, bus terminals and rail markers are square 7px nodes with a 1px stroke. Pending media is hatched at 135° in Hairline (1px lines every 11px) over Node Body. Lists use square markers.

## Components

### Nodes

Nodes are compact, legible cards of the tool, and each one is a link.

- **Structure:** A Node Body card with a hairline border and 4px radius. Its mono header strip (node name left, printed state right) sits over a hairline, with a grotesk title below.
- **Active:** The header fills with Chartreuse Signal, the state text ("in viewer") appears, and the bus port fills chartreuse.
- **Hover / Focus:** On fine pointers the border shifts to ink (150ms ease). Focus uses the global ring, a 2px ink outline offset by 3px.
- **Press:** Scales to 0.98 (160ms ease-out).
- **Pending node:** Same structure, with a printed count state ("0 nodes") and a hatched mono body.

### Network Boxes

A recessed Netbox Grey panel with a mono domain label (CPU, GPU). Its nodes hang off a 1px Wire Grey bus on the left, each joined by a 7px port. At 1180px and up the bus leaves through one output port at the bottom.

### Factory (home)

A canvas scene drawn in 2D with a pinhole camera and a painter's queue sorted by depth. Belt faces sort slightly farther away so whatever rides the belt is drawn over them; station portals have back legs only, so nothing stands between the camera and the ball. Solids paint black into a quarter-resolution glow buffer, which is blurred and added back, so light never shows through geometry. The camera rides springs and takes a small jolt when a letter lands or the ball bounces.

- **Crane:** The three letters wait heaped on the floor at three depths: the last N on its side at the back, the a on its side in front of its far end, the first N lying across the top. The crane takes them top-first; each turns upright and swings into line once clear of the heap. The plinth runs half a metre past the outer letters and always sorts behind them. It runs on its own clock, a critically damped follower of the scroll with a speed limit, so a fast scroll never yanks the load. The load only swings while it hangs, is heavily damped, and is steadied as it is lowered so it lands square.
- **The idea:** An icosphere (642 vertices) the stations work on, each blend tied to the scroll inside its stop so scrolling back undoes it. Raw, it is a faceted clay lump (a smooth field displaces it by up to 30%); it lands soft, squashing on a spring with clay crumbs and a low puff of dust, no sparks. Bloom lights it lime with a brief flash; the cloth polishes it into a smooth glossy sphere; IK sticks six retro-reflective capture markers on it one by one; terrain shapes it into a small world (sea, shore, grass, rock, snow), the markers gone. It rolls for real, so the lump tumbles.
- **Sparks:** Only where steel meets steel (the letters on the plinth): they leave white, cool through yellow and orange to dull red, fall, and skip once on the surface they came from.
- **Belt:** The ball follows the scroll with inertia and a 5 m/s limit. The XPBD curtain (20×16, with soft bending links) carries a test grid, ink squares two cells a side on chartreuse, as simulators texture cloth to show stretch: under PBD at few iterations the squares pull into tall rectangles, under XPBD they stay square. It is drawn as one surface: its triangles are sorted back to front and shaded smoothly from per-vertex light, so it never flickers. It is only simulated while the ball is near, and it sleeps once settled (a ball resting against it does not wake it), so it never buzzes at rest. It feels the sphere sweep across its substeps, so it is pushed at the ball's own speed.

- **Stations:** Each is touched only while the ball waits at it. A press on something movable (the bulb, the cloth, the IK target) holds it and keeps the page from scrolling; the turntable only takes sideways drags, so vertical drags over it still scroll. Leaving a stop puts the IK target back on the ball.
  - **Bloom:** A clear pear-shaped bulb on a cord, a spherical pendulum you can swing: a bakelite socket, a threaded metal cap, a coiled filament between two leads, a glass rim and one window reflection. The intensity fader (0–4, threshold tick at 0.85) drives it in HDR units: the filament goes from dull orange to white-hot and the glass warms from inside. Only the bulb, past the threshold, goes into the glow buffer and grows its own halo; the hall's bloom stays as it is everywhere else, so the ball and the ceiling lamps do not flare. The ball is lit by the bulb, not glowing: a warm diffuse falloff and a small glint on the side facing it, by power over squared distance. Five screens under the portal show the passes live (scene, bright > 0.85, blur H, blur V, sum).
  - **XPBD:** The curtain can be grabbed by its nearest particle. A PBD/XPBD switch and an iterations fader (2–40, the solver's substeps): PBD scales each correction by a stiffness, so it stretches and piles on the belt at few steps and stiffens with more; XPBD's compliance keeps the same material at any count. "Roll the ball" (or a tap on it) sends the ball through to the far side.
  - **IK:** Nobody touches the arm. A lime sight rides the ball until it is dragged; the hand stands 1.7 m back from it, towards the base, and eases there on an underdamped spring (joints glow while they move). Out of reach the arm stretches straight and a dashed line runs on to the target, with a ring where the hand should be. The head's camera renders the hall into a 320×180 feed on the back wall (CAM 1, a blinking dot, scanlines).
  - **Terrain:** A diamond-square model (33×33, 17×17 on phones) on a 16-sided drum with a lime ring, rising as the ball comes up the line. It spins with inertia (sideways drag) and turns slowly on its own. New seed, thermal erosion (0–40 steps) and a water level that floods the low cells. The height map it is built from hangs on the back wall.
- **Project card:** Dark glass (84% panel, 10px blur, 1px white hairline at 12%, 10px radius). Mono tag, title, how to play the station (the key words in bold), its controls, a looping highlight (the most striking few seconds of the project's captures, cut to `highlight.mp4` at 4:3), stack and an "Open case study" link. It fades and rises 14px (240–320ms); the station's video plays only while its card is up.
- **Reduced motion:** Springs snap, the crane's pendulum hangs still, the terrain does not turn on its own, and there is no shake, sparks or dust. Cards show their video with controls instead of autoplay.
- **Off screen:** Rendering stops while the stage is out of view.

### Game ("Desmontaje" / "Teardown")

An original block breaker. Each brick is a pixel of a word (NaN, XPBD, GPU, IK), and hit bricks fall away as tumbling rigid debris. A mono bar prints score, lives, word and best (kept in `localStorage`).

- **Paddle:** A spring with a speed cap, so it never jumps. A mouse aims it; a finger drags it by its own movement, so touching the board never teleports it. Arrows work too.
- **Overlay:** Ink at 86% with a 3px blur, and only a chartreuse pill button: the game explains itself. Its name stays for screen readers.
- **Start:** Scrolls the whole board into view and locks touch scrolling on the board only while playing. It pauses itself when the board leaves the screen or the tab hides. Space or Enter serves, P or Escape pauses.

### Chips (stack tokens)

- **Style:** Mono 0.6875rem in Ink Quiet on Node Body, with a hairline border, 4px radius and tight padding, wrapping with 0.375rem gaps.
- **State:** Static, with no selected or interactive variants.

### Navigation

- **Header:** The NaN mark left, then text links at 0.875rem and a mono EN/ES segmented control. The current language is ink-filled, and other options take a Netbox Grey fill on hover.
- **Links:** Their underline stays transparent at rest (1px, offset 0.35em) and fades to currentColor on hover (150ms ease). The current page keeps a 2px ink underline.
- **Path bar:** A lowercase mono breadcrumb with Wire Grey slashes.
- **Case rail:** A sticky list of h2 sections on a 1px Wire Grey spine. Each section has a square marker, and the current one fills chartreuse with an ink stroke and ink text.

### Figures

A mono figure bar printing `FIG major.minor` from CSS counters. Below it sits a dark 4px box holding video or image at cover fit. Without an asset, the box becomes the hatched pending body: a node still cooking. A Node Body plate (hairline border, 4px radius) is centred in it. The plate prints "in progress" / "en proceso" in mono at 0.75rem / 500, after a 56px wire between two square 7px ports. The figure's description is not shown while it cooks. It only becomes the asset's alt text. Looping videos play only while on screen and never autoplay under reduced motion.

### Halls (Experiments and GPU)

- **Lights:** As in the factory, the hall's lamps start up with a flicker over the first few percent of scroll, then the camera, a spring with mass, travels to each stop.
- **GPU, the control room:** Seven monitors on a gently curved bank, four above and three below, each a bezel around the capture with a scanline glass and a name plate with an LED. They switch on in turn like tubes (a line that opens to the full screen). At each stop the camera closes in on one monitor, which plays, while the rest dim. The card carries the title, the whole blurb, the stack, the capture link and credits; the monitor is the capture.
- **Console:** Under the live monitor, the keys the capture presses as physical caps, one cap per real key. A key that cycles through modes ([S] gouraud, flat, phong, toon) is one cap whose label changes as it goes down; a key marked "+" adds to what is on, so the earlier caps stay lit. A state without a key ("local light") is a plain label. It follows each entry's `keys` against the video's own clock.
- **Experiments, the test floor:** Three bays painted on the floor behind hazard stripes, each running the experiment's algorithm live: two flocks racing on a looping road (tap to drop a cone), 25 agents routed with A* on a grid (tap or drag to raise or clear walls), and tabular Q-learning on a slippery frozen lake, with the greedy arrows, a value tint and its learning curve painted beside it (tap to start again). They are small re-creations; each card carries the whole blurb and a link to the original program's capture.
- **Cut off:** When walls shut agents out of the goal, they walk to the closest spot they can reach and wait there, grey and crossed with a calling ring; their route turns dashed, the goal pulses, the floor that can no longer reach it is hatched and the card says how many are cut off. Opening a gap sends them all through.
- **Capture viewer:** A card's "Watch capture" is a thumbnail of the poster with a chartreuse play mark. It opens the recording large in a modal over the hall (title, Close, native controls), with the GPU console under it pressing the capture's keys. Esc, Close or the backdrop close it. Without script the link opens the video file. On phones the card puts the hint and the capture link under the title and lets the blurb scroll inside it, at most 46% of the screen.
- **Credits:** Third-party assets in a capture are credited in its card, linked to their source and licence, opening in a new tab.
- **Reduced motion:** The camera snaps, the tubes are simply on, the bays hold still and captures show native controls instead of playing.

### Contact Card

On About, the contact links are printed on a trading card kept in a clear sleeve. On the night page the card keeps its own daylight print: the light tokens are restored inside the sleeve, so the card is the same object it always was, sitting in the bench's light.

- **Front:** A node in card proportions (5:7, sized in em from `--card-w`, 18.5rem at most). It has a mono header strip that reads "contact" and an art window that takes all the height the print leaves. Below are the name in the Title style and a parameter list with mono labels and underlined links. GitHub and LinkedIn open in a new tab; the email opens the mail app.
- **Art:** A portrait cut out of its photo, in its own colour, over a wall of NaN. The wall is the Brand style at 1.872em in the card's own greys on Netbox Grey: rows tilted 24° upwards, alternating Node Body and Network Ground, every other row pulled back by 1.3em. It is offset so that one NaN shows whole in the space in front of the face, even with the card in the sleeve. The portrait is held to the bottom-right corner with a soft ink shadow baked into the image, and the chin sits just above the sleeve's mouth. It is the one image off the viewer ground: the cutout leaves no rendered frame, and what fills the window is type.
- **Foil:** While the card turns in the hand, a band of silver light crosses the portrait and picks out a fine dot screen in its highlights (white at color-dodge: the wall flares towards white and the dots show on the hair and skin). Where the band sits and how strong it is follow the card's angle from its tilt and turn; it also sweeps across once as the card leaves the sleeve. Square to the screen and still, there is none. There is none under reduced motion or without script either. It stays silver: chartreuse is for the header.
- **Back:** Ink velvet (#0b0c0e) with a faint white inset frame: a fine grain over the whole face and a soft rim of light at the edges. As the card leans, the dark centre slides across and the rim brightens, the way pile catches grazing light; under reduced motion it stays still. Behind everything, NaN twice in the Brand style at 9.5em, cropped by the card's edges, pressed into the velvet (#050506 with a hairline highlight). On top, the wired N (the favicon mark without its tile: Network Ground stems, Chartreuse wire) at 5.6em, and "Not a Number" in tracked mono capitals, Viewer Ink Quiet. Below them, a QR code that opens the contact file: ink squares on an 8.5em Node Body plate whose padding is the quiet zone, captioned in mono Viewer Ink Quiet ("Scan to save my contact").
- **Sleeve:** A frosted film over the lower 44% of the card (Node Body at 42% over a 0.2em backdrop blur), with two white sheen bands, a white top edge, a faint welded seam and a thumb notch at the mouth. Through it the name and links read as shapes, not text, so the way to them is taking the card out. A Chartreuse Signal band runs along the mouth, cut by the notch, with a thick dashed ink arrow pointing out at each end and no words. It stays when the card is out, as part of the sleeve. The card's edges are 0.18em thick, seen only when it turns.
- **Actions:** Under the hint, the tray holds a strip drawn like the mode switch: "Save contact" links to the contact file (`/fernando-abad-lopez.vcf`, vCard 3.0 with name, email, site, GitHub, LinkedIn and a photo cut from the card art). "Share" opens the system share sheet with that file, or with the page where files can't be shared; it shows only where there is a share sheet. The strip never widens the holder.
- **States:** The header is always filled with Chartreuse Signal, in the sleeve and out of it; the card's state never changes its colour. The header button reports it with `aria-pressed`. A mono hint under the sleeve names the action for mouse, touch or keyboard.
- **Interaction:** A click or tap lifts the card straight out of the sleeve, then carries it on an arc beside the holder, or in front of the sleeve when there is no room. Out of the sleeve, it tilts towards the pointer and turns over when dragged sideways (← → on the keyboard). Another click puts it back, and a click mid-flight reverses it. The addresses stay selectable. Tabbing onto a link takes the card out.
- **Depth:** The card and the sleeve never sort by depth. The perspective sits on the pocket, which stays flat, and stacking order decides: the sleeve covers the card until its bottom edge clears the mouth, then the card is in front. A card turning in front of the sleeve never cuts into it.
- **Rendering:** 3D transforms are used only while something moves. At rest the card is plain 2D. Out and still, it gets an equivalent 2D transform, so the text stays crisp.
- **Hit-testing:** Only the card's faces and edges take the pointer, never the 3D wrappers around them, so a link under a tilted card is still the link.
- **Without script:** The sleeve stays clear and carries no band. The card stays in it and its links work through it.

### Code

Inline code is a Node Body chip with a hairline border and 3px radius at 0.84em. Code blocks are dark viewer-ground panels at 0.8125rem / 1.65 that span both body tracks.

### Motion

- **Easing:** ease-out `cubic-bezier(0.23, 1, 0.32, 1)` for entrances and presses. ease-in-out `cubic-bezier(0.77, 0, 0.175, 1)` for drawing wires. Colour, border and underline transitions deliberately use plain `ease` at 150ms.
- **Evaluation order (first visit only):** An inline script sets `data-cook` before first paint on a home page, once per session, and never under `prefers-reduced-motion`. Nodes resolve over 460ms ease-out (from 0.4 opacity, 6px down, 2px blur), staggered 70ms by network index, with the output node at 820ms. Wires draw over 480ms ease-in-out from 360ms. The attribute is then removed.
- **Active wire flow:** After the entrance, the active wire's dashes flow continuously (700ms linear loop). This only runs when motion is allowed.
- **Cooking plate:** A pending figure's small wire flows on the same 700ms loop, only while the figure is on screen and motion is allowed. Nothing else in the plate moves.
- **Figure reveal:** Behind `@supports (animation-timeline: view())`, figure boxes unclip from a 10% top inset and 0.4 opacity across the first 55% of their view entry.
- **Contact card:** The card travels for 900ms with an ease-in-out cubic. It rises straight out until its bottom edge clears the sleeve, then arcs into place, leaning back up to 9° on the way. On fine pointers it rises 0.55em while hovered in the sleeve. Tilt follows the pointer (up to 8° and 10°), and turning snaps to the nearest face on a spring. Under reduced motion it jumps between places, never tilts, and turns without easing.
- **Navigation:** The node name morphs into the case study's "Node" parameter via a shared view-transition name. The header does not animate.
- Content is always visible without motion. Every animation here is additive.

## Do's and Don'ts

### Do:

- **Do** reserve Chartreuse Signal for the active or current item, and keep it off body text and large fills.
- **Do** put rendered or computed content (canvas, video, code) in a dark viewer-ground frame with a 4px radius.
- **Do** print states as mono text inside the node, figure bar or plate ("in viewer", "in progress", "0 nodes").
- **Do** use Martian Mono only for identifiers, parameters, readouts, figure labels and code. Use wide, heavy Martian Grotesk for names and titles.
- **Do** separate surfaces with 1px Hairline rules and tonal steps (ground → netbox → node body).
- **Do** gate hover styles behind `(hover: hover) and (pointer: fine)`, and gate all keyframe motion behind `prefers-reduced-motion: no-preference`.
- **Do** mark missing media with the hatched pending body and its in-progress plate, never with a stand-in image.

### Don't:

- **Don't** add box-shadows or elevation on hover. Hover changes stroke or fill colour.
- **Don't** introduce a second accent colour or a dark-mode theme.
- **Don't** use any radius other than 4px (3px for inline code, 1px insets for flush children).
- **Don't** draw SVG wires into the output node where it doesn't sit below the graph (below 1180px).
- **Don't** fall back to a hero-over-card-grid layout or a near-black neon dev-portfolio look.
- **Don't** badge states with pills or coloured tags.
