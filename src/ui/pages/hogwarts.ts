import { layout } from '../layout.js';
import { THREE_IMPORT_MAP } from '../three.js';

/** Styles and scripts live in public/assets; this is the frame they fill. */
export function hogwartsPage(): string {
  return layout('Hogwarts', '/dashboard/hogwarts', `
    <link rel="stylesheet" href="/assets/mission.css">
    <link rel="stylesheet" href="/assets/hogwarts.css">
    <div class="hw" data-cast="hogwarts">
      <div class="hw-head">
        <span class="title">Hogwarts</span>
        <span id="hw-counts"></span>
        <span id="hw-cup"></span>
        <button class="btn quiet" id="hw-reset">Whole castle</button>
      </div>
      <div class="hw-stage" id="hw-stage">
        <canvas id="hw-canvas"></canvas>
        <div class="hw-labels" id="hw-labels"></div>
        <p class="hw-notice" id="hw-notice" role="status">Opening the gates…</p>
      </div>
    </div>
    ${THREE_IMPORT_MAP}
    <script src="/assets/agent-panel.js"></script>
    <script type="module" src="/assets/hogwarts.js"></script>
  `);
}
