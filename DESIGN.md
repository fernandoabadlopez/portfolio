---
name: NaN
description: Portfolio of Fernando Abad López laid out as a live node network, wired from CPU simulation to GPU pixels into one output.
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
  node-output:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.network-ground}'
    rounded: '{rounded.base}'
    width: '15rem'
  netbox:
    backgroundColor: '{colors.netbox-grey}'
    rounded: '{rounded.base}'
    padding: '0.625rem 0.625rem 1rem 1.75rem'
  params-pane:
    backgroundColor: '{colors.node-body}'
    textColor: '{colors.ink}'
    rounded: '{rounded.base}'
    padding: '0.875rem'
  viewer-frame:
    backgroundColor: '{colors.viewer-ground}'
    textColor: '{colors.viewer-ink}'
    rounded: '{rounded.base}'
  mode-button:
    backgroundColor: '{colors.node-body}'
    textColor: '{colors.ink-quiet}'
    typography: '{typography.label-small}'
    padding: '0.4rem 0.5rem'
  mode-button-hover:
    backgroundColor: '{colors.network-ground}'
    textColor: '{colors.ink}'
  mode-button-pressed:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.network-ground}'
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

**Creative North Star: "The Node Network"**

The site is laid out like a compositing or procedural node graph (Houdini, Nuke). The work sits in network boxes grouped by where it runs, CPU or GPU. Each case study is a node, named by its slug. Wires carry the evaluation from the boxes into one output node, NaN. The ground is a cool, even grey. Node bodies are a shade lighter, and anything rendered or computed (the live cloth, videos, code) sits inside a dark viewer frame. The page reads as a working tool, not a showcase. Status is printed inside the nodes as text, never pinned on as a badge.

Density is medium. Nodes are compact, with a mono header strip and a proportional title, and case studies open into a long read at a fixed measure. The type does the expressive work: Martian Grotesk set wide and very heavy for names and titles, regular for reading. Martian Mono is kept for identifiers, parameters, figure labels and code. Surfaces are flat. Structure comes from 1px hairlines, tonal steps between ground, box and node, and one signal colour that marks what is active.

There is one theme: a light ground with dark viewer frames. There is no dark mode and no toggle. The system rejects both the name-hero-over-project-card-grid layout and the near-black neon developer portfolio.

**Key Characteristics:**

- Cool grey tonal layering (ground, netbox, node body) with hairline rules and no shadows. The contact card lifted out of its sleeve is the one exception.
- One chartreuse signal for the active path: the flowing wire, the selected node header and its port, the current rail section, and text selection.
- Wide, heavy Martian Grotesk for display. Martian Mono only for things a tool would print.
- A single 4px corner radius on every surface. Ports and rail markers are square 7px nodes.
- Dark viewer frames hold everything rendered: canvas, video, code.
- Motion follows evaluation order: nodes resolve, wires draw, the output resolves last.

## Colors

A near-monochrome, cool grey instrument palette with one high-voltage chartreuse signal.

### Primary

- **Chartreuse Signal** (chartreuse-signal): Marks the active path only. It fills the selected node's header strip and its bus port, colours the flowing dashes of the active wire (over an ink casing), fills the current section marker in the case-study rail, and backs the text selection. It also highlights the grab and pin points in the live cloth canvas. It never fills a large area and is never used for text on the grey ground.

### Neutral

- **Network Ground** (network-ground): The page background, sticky header and `theme-color`. It is also the text colour on ink surfaces.
- **Node Body** (node-body): Node, parameter pane, stack token, path bar, inline code and unpressed switch backgrounds, plus port fills.
- **Netbox Grey** (netbox-grey): The recessed box that groups nodes by domain, and the hover fill for language options.
- **Ink** (ink): Primary text, node hover borders, port outlines, the output node, the pressed switch, the current language, the focus ring and the active wire casing.
- **Ink Quiet** (ink-quiet): Secondary text, including role line, taglines, parameter labels, footer, rail links, figure bars and stack tokens.
- **Wire Grey** (wire-grey): Inactive wires, bus lanes, the rail spine, path separators, list markers, resting link underlines and the scrollbar thumb.
- **Hairline** (hairline): Every 1px rule and border on the light ground. It also draws the hatching lines on pending media, the border of its in-progress plate and the gutter lines of the mode switch.
- **Viewer Ground** (viewer-ground): The inside of dark frames: cloth viewer, figure boxes, code blocks. It shares ink's value but is a separate role, so frames can be retuned without touching text.
- **Viewer Ink** / **Viewer Ink Quiet** (viewer-ink, viewer-ink-quiet): Readouts and labels inside dark frames.
- **Viewer Hairline** (viewer-hairline): Rules between the viewer's bands and its stage.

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
- **Display** (850, clamp 2.1–5.25rem, stretch 138%, line-height 0.95, balanced): The home name only.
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

**Home network.** The grid areas are graph, viewer and lower row. The lower row holds the parameter pane and the output node.

- **Below 480px:** The nav splits into two rows (mark and language switch on top, links below at full width). The technique switch becomes a 2×2 grid. Parameter lists stack each label above its value.
- **Below 768px:** Netboxes stack in one column, each with its own vertical bus lane. Nodes show their tagline and stack inline. The parameter pane keeps only the name and the open link. The order is graph, viewer, parameters, then NaN last.
- **768px and up:** The graph has two netbox columns. The lower row is a flex row with a 15rem output node. Node details hide, and the parameter pane shows tagline and stack. Up to 1179px, the viewer splits 3fr/2fr, with the frame spanning two rows beside the switch and note. Figure pairs go two-up.
- **1180px and up:** The network becomes 7fr/5fr. The viewer spans the right column, and the output node sits left of the parameter pane directly under the graph. SVG bezier wires and the box output ports appear only here, where the output node sits under the graph so the wires can drop straight into it. The case study gains a sticky 13.5rem section rail beside the body.

**Case study.** The body is a two-track grid: prose at `min(68ch, 100%)` plus trailing space, capped at 64rem. Figures, code blocks and full-width elements span both tracks. Figure boxes use 16:9 for hero figures and 4:3 for inline and gallery figures.

**Gallery.** One netbox under the page title holds the whole gallery. Its mono label prints the count ("7 nodes"), and every entry hangs off the bus as a gallery node. From 900px the capture and the text sit side by side at 3fr/2fr, with the text at least 17rem wide. Below 900px they stack, capture first.

**About.** Two boxes, like the home network's two. The text sits in a Netbox Grey box on the left that takes whatever width the holder leaves, so the two boxes fill the row; its paragraphs keep the reading measure. The contact card's holder sits on the right. They are side by side from 960px and stack below it.

### Named Rules

**The Wires Only Where They Land Rule.** Draw SVG wires only when the output node sits below the graph. Wherever it follows the viewer, each box keeps its own bus lane instead.

## Elevation & Depth

The system is flat, with no box-shadows anywhere. Depth comes from three tonal layers: Network Ground, the recessed Netbox Grey box, and the lighter Node Body raised inside it. Edges are 1px hairlines, and dark viewer frames punch through the page for rendered content. Hover darkens a node's border to ink instead of lifting it.

### Named Rules

**The Hairline, Not Shadow Rule.** Separate with a 1px Hairline or a tonal step, never with a shadow. Hover and focus change stroke colour, never elevation.

**The Object Exception.** The contact card is a physical object in 3D, not UI chrome. When it is lifted out of its sleeve it casts a soft shadow (ink at 55%, 14px blur, up to 0.3 opacity, offset down and right) on whatever is beneath it. No other element gets a shadow.

## Shapes

One gentle radius (4px) covers nodes, boxes, frames, panes, tokens, the switch and the language control. Inline code uses 3px, and the node header and hatched pending body inset theirs by 1px so they sit flush inside their parent. Ports, bus terminals and rail markers are square 7px nodes with a 1px stroke. Wires are cubic beziers, 1.5px at rest and 2px with 7/5 dashes over a 4.5px ink casing when active. Pending media is hatched at 135° in Hairline (1px lines every 11px) over Node Body. Lists use square markers.

## Components

### Nodes

Nodes are compact, legible cards of the tool, and each one is a link.

- **Structure:** A Node Body card with a hairline border and 4px radius. Its mono header strip (node name left, printed state right) sits over a hairline, with a grotesk title below.
- **Active:** The header fills with Chartreuse Signal, the state text ("in viewer") appears, and the bus port fills chartreuse.
- **Hover / Focus:** On fine pointers the border shifts to ink (150ms ease). Hover or focus previews that node's technique in the viewer and loads its parameters. Focus uses the global ring, a 2px ink outline offset by 3px.
- **Press:** Scales to 0.98 (160ms ease-out).
- **Output node (NaN):** An ink card with ground-coloured text, the mark as its name, and "About" as its title. The title underlines on hover.
- **Pending node:** Same structure, with a printed count state ("0 nodes") and a hatched mono body.

### Network Boxes

A recessed Netbox Grey panel with a mono domain label (CPU, GPU). Its nodes hang off a 1px Wire Grey bus on the left, each joined by a 7px port. At 1180px and up the bus leaves through one output port at the bottom.

### Viewer

A dark frame for the live XPBD cloth. It has a top mono band (mode name, drag hint) and the canvas stage (16:11, grab cursor). A bottom band carries tabular readouts (a live stat plus solver settings). Both bands keep a constant height so the switch beneath never moves.

- **Snow technique:** The cloth turns cold slate under a coat of rime. The coat creeps in from the edges and a few nucleation spots, and fine crystals throw four-point glints. Snow settles on the faces that point up. Dragging or shaking breaks crystals off as tumbling flakes and the snow off as clumps, both falling under gravity on the cloth's wind. The bare fabric shows until the frost grows back. The readout prints snow coverage and the flakes in the air. Under reduced motion the cloth starts frosted and nothing flies: broken frost just vanishes.

### Technique Switch (segmented buttons)

- **Shape:** Mono buttons in a Hairline-backed strip with 1px gaps, clipped to 4px.
- **Default:** Node Body with Ink Quiet text.
- **Hover:** Ground fill with ink text (150ms ease).
- **Pressed:** Ink fill with ground text (`aria-pressed`).
- **Press:** Scales to 0.97 (160ms ease-out).

### Parameter Pane

A Node Body pane with a hairline border and 0.875rem padding. It holds the mono node name, the grotesk tagline, stack tokens and a 600-weight "Open case study" link with a Wire Grey underline. When content swaps, the pane fades in from 0.35 opacity and 2px blur over 180ms ease-out (skipped under reduced motion).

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

### Gallery Node

A node that shows a technique instead of linking to one. It has the same border and mono header strip (slug only, no state) but no hover, press or active state.

- **Body:** A grid with 0.625rem padding. It holds a dark viewer box with the looping capture, then the title in the Title style, the blurb in Ink Quiet at 1.6 line height (56ch at most), the stack chips and, if the capture shows someone else's assets, their credits.
- **Capture:** A muted MP4 with a WebP poster. Nothing loads until the node nears the screen, it plays only while on screen, and under reduced motion the poster stays with native controls. A dark key chip over the capture names the program's current mode in mono, after a chartreuse square (`[R] refraction`); a grey square marks the starting state, before any key. The chip is HTML, not burned into the video. Each entry lists its keys with their times (`keys` in the frontmatter), in its own language, and the chip follows the frame on screen, so it never shows over the poster. It scales with the video like the capture's own pixels (2.03% of its width), but stays between 0.6875rem and 0.875rem so it reads on a phone, and it moves to the top while native controls show.
- **Credits:** Third-party assets in the capture (a cube map, a light probe, a model) are credited under the stack chips: a mono "Credits" label, then one line each in Ink Quiet at 0.8125rem, naming the asset and its author, linked to its source, and its licence after a middle dot, linked to the licence text when there is one. Links open in a new tab. Each entry lists them under `credits` in the frontmatter, in its own language.
- **Enlarge:** A small ink button in the capture's top-right corner, drawn like the key chips, opens it big (a click on the playing capture does too). The capture grows out of its place into a node over the page dimmed with ink at 88%: a mono head strip with the entry's name and "Close", and the capture at 4:3, as large as the screen allows up to 80rem, with native controls and its key chips. It picks up at the moment the small one had reached, and the small one waits. Esc, "Close" or a click beside the node shrinks it back into its place (420ms out, 320ms back, exponential ease-out). Where the dialog would grow the capture by less than 25%, as on a phone held upright, the button opens the system's full-screen player instead. Under reduced motion it opens and closes without moving and nothing plays on its own.
- **Missing media:** An entry without its file shows the pending plate from Figures. An empty gallery is a single pending node.

### Contact Card

On About, the contact links are printed on a trading card kept in a clear sleeve, inside a Netbox Grey holder that fits the sleeve.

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
