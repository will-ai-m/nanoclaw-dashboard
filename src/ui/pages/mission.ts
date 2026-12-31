import { layout } from '../layout.js';
import { THREE_IMPORT_MAP } from '../three.js';

/** Styles and script live in public/assets; this is the frame they fill. */
export function missionPage(): string {
  return layout('Mission Control', '/dashboard/mission', `
    <link rel="stylesheet" href="/assets/mission.css">
    <div class="mc">
      <div class="mc-head">
        <h2>Mission Control</h2>
        <span class="mc-summary" id="mc-summary" aria-live="polite"></span>
        <span class="mc-live" id="mc-live"></span>
        <span class="seg" id="mc-cast" role="group" aria-label="Who plays the agents"></span>
      </div>
      <div class="mc-stale" id="mc-stale" role="status" hidden></div>

      <section class="mc-section" id="mc-needs" hidden>
        <header><h3>Needs you</h3></header>
        <div id="mc-needs-list"></div>
      </section>

      <section class="mc-section">
        <header><h3>Working now</h3></header>
        <div id="mc-now"><p class="mc-empty">Loading…</p></div>
      </section>

      <section class="mc-section">
        <header><h3>Everyone</h3><span class="end seg" id="mc-range" role="group" aria-label="Time range"></span></header>
        <div class="party" id="mc-party"></div>
        <button class="btn quiet more" id="mc-dormant" hidden></button>
      </section>

      <section class="mc-section">
        <header><h3>What got done</h3></header>
        <ul class="feed" id="mc-feed"></ul>
      </section>
    </div>
    ${THREE_IMPORT_MAP}
    <script src="/assets/agent-panel.js"></script>
    <script src="/assets/mission.js"></script>
  `);
}
