# Agent brief - shared by every fan-out page of learn-ship-data-app-aws-with-phoebe

You are writing ONE static HTML session page. No servers, no npm. **If your target file already
exists on disk, do not write it; report that and stop.** Write the file, return its path and one
line of coverage. No HTML in your reply.

## Read first, in this order

1. The template page. Copy its structure, classes, SVG grammar and quiz markup EXACTLY (each quiz
   question has FOUR options, "A · ..." to "D · ..."):
   `/Users/phoebe.fu/Documents/claude_work/github_repo/learn-ship-data-app-aws-with-phoebe/courses/01-the-request-path-end-to-end.html`
   For rhythm on a page with a widget, also skim
   `/Users/phoebe.fu/Documents/claude_work/github_repo/learn-ship-data-app-aws-with-phoebe/courses/06-ship-it-and-will-it-hold.html`.
2. The source map: every verified number, its evidence tier, per-session coverage, the seams, the
   exercise canon for YOUR widget mode. Use ONLY its numbers; never invent a statistic; if a fact is
   missing, teach the uncertainty.
   `/Users/phoebe.fu/Documents/claude_work/github_repo/learn-ship-data-app-aws-with-phoebe/materials/official-course-map.md`
3. The stylesheet `:root` block (first 30 lines) for the palette tokens:
   `/Users/phoebe.fu/Documents/claude_work/github_repo/learn-ship-data-app-aws-with-phoebe/assets/style.css`

## Page skeleton (keep every component)

toolbar (crumb EXACTLY "learn-ship-data-app-aws-with-phoebe / Session N of 6", #toggle-all,
#zoom-toggle) · masthead (eyebrow "Learn Ship a Data App on AWS with Phoebe · Session N of 6", h1 with
one `<span class="accent">`, .sub, .chip-row with the level chip (🟡 Core for sessions 2 and 3, 🟠
Stretch for 4 and 5) and the two audience chips and "45 min" exactly as in the template, .agenda a1-a4)
· main.wrap · section#intro (Part 0: kicker, .lede, .legend pills, .callout.win "★ What you walk out
with tonight") · 3 Parts, each `section.section#part-N` with section-kicker (klabel "Part N · covers
...", h2, `.tag.concept "N min live"`), a `.lede`, ONE figure, `details.card` accordions (summary:
`.mode.live` or `.mode.self`, title, `.mini`, `.caret ▶`), at least one `.callout.example` with
`span.ex-pill` "Real world" on the page · section#demo-1 Build-along (kicker `.tag.demo "★ 22 min ·
everyone builds"`, .lede, ONE figure, `.steps > .step`, each with a `.prompt-box.good` carrying a
`span.label`, and the page's widget `<div class="sda-bench" data-mode="MODE"></div>` placed between
two `.steps` blocks as in the template) · section#exercise Homework (ol, 4 items) · section#quiz (3 x
`.quiz-q data-answer="0-based"`, `p.qtext`, four `button.qopt` "A · ...", `p.qwhy`; one
`p.quiz-score` after the last) · section#official, h2 EXACTLY "What this session teaches, and where it
came from", `.covered > .covered-row` (pill solid ✓ / light ◐ + name + note), then the `.mono` line
EXACTLY "Every fact on this page, and its verification tier, is recorded in the course's source map."
· section.cheat#cheatsheet (h3 "Session N cheat sheet <span>· pin this</span>", .grid-2 of six
.cheat-item) · `.callout.next` with `.nx-pill` "Next session" · footer.pagefoot · scripts at the end
EXACTLY:
`<script src="../assets/sda-sample.js?v=1"></script>` `<script src="../assets/sda-live.js?v=2"></script>`
`<script src="../assets/app.js?v=1"></script>`.

Head: the template's social meta block with this page's own title/description/url;
`<title>Session N · <title> - learn ship a data app on aws with phoebe</title>`;
`<link rel="stylesheet" href="../assets/style.css?v=1">`. Nothing else external.

First `details.card` in the FIRST Part is `open`; no other. Sentence case headings. Warm
practitioner voice, concrete, never dry. Inside prompt-boxes escape `&` `<` `>`. 450 to 650 lines
is guidance about depth, never a target: never collapse whitespace, dissolve a list into a
paragraph, or drop a component to fit.

## Hard rules (a violation is rework)

- NEVER an em dash or en dash, anywhere (prose, code, aria-labels, comments). Hyphen only.
- NEVER a cross mark (✗ ✘ ✕ ❌ ×) anywhere, including figures; label a state in words ("blocked",
  "refused"). For multiplication write "x".
- No meta text: never "this course", "in this course", "the course teaches", "banned here". State
  the professional norm directly with its reason. The two exact estate phrases above are the only
  self-references; "session 5" cross-references are fine.
- Attribution "by Phoebe Fu". Never "built with" a tool.
- Every number comes from the map or is labelled constructed. Every number a page quotes from a
  widget must be one the widget actually prints (the map's exercise canon lists them).
- Contested or missing evidence: teach the disagreement; never resolve what the literature has not.
- Citations in the exact form of the map's appendix; anything marked R is "reported".
- NEVER "lottery" or "lotteries".
- English words only on these pages.
- Learners have NO AWS account. Never "log in to your account" or "in your console". CLI, JSON and
  task definitions are walkthroughs read on the page; any output is labelled "illustrative output".
- Light surfaces only: no dark fills behind text, no dark panels.
- Titles, widget ids and class names must not collide with siblings: do not use the titles "The
  front door", "The capacity bench" or "Ship it"; use only `sda-` widget classes that exist; figure
  prefixes as given below.
- Running case: "Constructed Ironbark Freight example" printed at least once in every Part and in the
  build-along. Never Phoebe's own platform, employers or clients. Documentation IPs and account
  111122223333 only.
- Seams: VPC, subnets, security group basics, endpoints, roles, ECR, CloudWatch are the foundation
  course: one-line recap + link https://phoebefu6.github.io/learn-aws-foundation-with-phoebe/ (never
  reteach). Dockerfiles: https://phoebefu6.github.io/learn-docker-containers-with-phoebe/ . The GitLab
  and Scalr deploy path is "elsewhere in the series", no link.

## Figure grammar (hand-drawn, every figure)

Palette, ONLY these hexes (no invented greys): ink `#22200F` · muted `#58543C` · accent text/axis
`#635C34` · deep `#3E3A20` · primary (hachure stroke only) `#7D754A` · soft `#D8D3B5` · tint
`#F7F5EA` · hairline `#EAE7D8` · contrast `#FF9900` · `#FFFFFF` · universal reds `#991B1B` `#FEF2F2`
`#FCA5A5` only for a wrong-way panel.

- `<figure class="zoomable">` > `<svg viewBox="0 0 880 H" xmlns="http://www.w3.org/2000/svg"
  role="img" aria-label="the data, not the shape">` > `<defs>` + `<style>` + content, then
  `<figcaption>🔍 Click to zoom - takeaway</figcaption>`. Grow H, never W.
- Prefix unique per figure, used for every class and id: `sNa`, `sNb`, `sNc`, `sNd` where N is the
  session number (s2a ... s2d), in page order.
- `<defs>` holds, with prefix P: a wobble filter `id="PSk"` (`feTurbulence type="fractalNoise"
  baseFrequency="0.02" numOctaves="2" seed="<int>"` + `feDisplacementMap scale="2.4"
  xChannelSelector="R" yChannelSelector="G"`, `x="-3%" y="-3%" width="106%" height="106%"`), when
  needed a hachure pattern `id="PHc"` (7x7 userSpaceOnUse, rotate(-38), one `#7D754A` line, opacity
  .5), and an open arrowhead `id="PAr"` (path `M1 1 L9 5 L1 9`, fill none, ink stroke 1.6). ALL
  shapes sit inside ONE `<g filter="url(#PSk)" fill="none" stroke="#22200F" stroke-width="2"
  stroke-linecap="round" stroke-linejoin="round">`; rects carry a tiny rotation (under 1 degree for
  panels, -4 to 4 for hand-placed items). Fills: white, tint `#F7F5EA`, the hachure for "the data",
  and `#FF9900` ONLY for the one thing the figure is about. Text on `#FF9900` is ink `#22200F` (set it
  with an inline `style="fill:#22200F"` if its class is muted). If a label sits on a hachure fill,
  put a plain white rect behind the label OUTSIDE the filtered group, as the template does.
- Text classes: `.PH` 800 12px ink heading · `.PL` 600 12px ink label · `.PS` 400 11px muted ·
  `.PV` 800 15-18px `#3E3A20` value · `.PA` 700 11px `#635C34` axis caption · `.PN` 400 12px muted
  note. Font stack `Inter, sans-serif`. ALL `<text>` OUTSIDE the filtered group, never below 10.5px.
- Fit: max chars ≈ (box width - 20) / 7 at 12px, 6.4px/char at 11px; full-width note under 110
  chars; 40px between neighbouring point labels; bottom note 22px below the last row, H clears it by
  8px. No path or arrow may cross a label. Hand-stacked items must not overlap as painted rects.
  When in doubt, shorten.
- Floor: one figure per Part plus one in the build-along. Draw the MECHANISM (the request matched
  against cache behaviours in order; the IP set and default action deciding; listener rules by
  priority; the prefix list filling security group slots; a task definition's parts; Little's law
  turning rate x time into tasks; security group chaining; the connection budget against
  max_connections; a proxy multiplexing many client connections onto few database connections),
  never a metaphor literally, never decoration.

## Voice and honesty

Every Part gets a real-world story from the map's "Real-world stories" or a verified fact with its
quote. Constructed values say "constructed" on the page. Contested points to teach as disagreements:
Service Connect vs an internal ALB (session 4); custom header vs prefix list vs VPC origins as ways
to stop CloudFront bypass (session 3: each has a real limit). Modelled things on widgets are labelled
on the widget already; restate the label in prose where you quote a widget number.

## Cross-links (absolute URLs)

- Foundation: https://phoebefu6.github.io/learn-aws-foundation-with-phoebe/ (its sessions:
  courses/02-a-vpc-with-private-subnets.html, 03-endpoints-instead-of-the-internet.html,
  04-roles-trust-and-oidc.html, 05-ecr-where-images-live.html)
- Docker: https://phoebefu6.github.io/learn-docker-containers-with-phoebe/
- Hub: https://phoebefu6.github.io/learn-with-phoebe/

## Footer chain and session titles

Footer left: "Session N of 6 · learn-ship-data-app-aws-with-phoebe · by Phoebe Fu &nbsp;·&nbsp; 📚 <a href="https://phoebefu6.github.io/learn-with-phoebe/">Learn with Phoebe ↗</a>"
Footer right: `<a href="PREV">← Prev: <title></a> &nbsp;·&nbsp; <a href="NEXT">Next: <title> →</a>`.

Session titles (exact, sentence case, one accent span in h1, accent in brackets):
1. 01-the-request-path-end-to-end.html · The request path, [end to end]
2. 02-cloudfront-and-a-waf-allow-list.html · CloudFront and a WAF [allow-list]
3. 03-the-alb-listeners-rules-and-targets.html · The ALB: listeners, rules and [target groups]
4. 04-services-on-fargate.html · Services on [Fargate]
5. 05-rds-postgres-for-platform-data.html · RDS Postgres for [platform data]
6. 06-ship-it-and-will-it-hold.html · Ship it, and [will it hold?]

## Widget API (already built; just place the div and quote its printed numbers)

- `data-mode="allow"` (session 2): textarea of CIDRs + default action; prints "N of 6 test addresses
  get in · the IP set covers M addresses" and per-address "Allow/Block: ... decided by ...".
  Optional `data-cidrs="a|b|c"`.
- `data-mode="rules"` (session 3): listener rule table, a path input, a source select; prints
  "<path> → <action> (<rule>)" and the five probes. Optional `data-path`.
- `data-mode="size"` (session 4): fields rate, time, limit, target, CPU, memory; prints "In flight at
  once: 40 · tasks needed: 8" for the defaults, and validity of the Fargate pair.
- `data-mode="budget"` (session 5): class select + tasks, maximumPercent, pool, admin; defaults print
  "405 connections asked for, room for 222: breaks, 183 over". Optional `data-pool`.
Exact printed values are in the map's "Session-exercise canon".
