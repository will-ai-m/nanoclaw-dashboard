import { layout } from '../layout.js';
import { THREE_IMPORT_MAP } from '../three.js';

/** Styles and scripts live in public/assets; this is the frame they fill. */
export function office3dPage(): string {
  return layout('3D Office', '/dashboard/office-3d', `
    <link rel="stylesheet" href="/assets/mission.css">
    <link rel="stylesheet" href="/assets/office-3d.css">
    <div class="o3" data-cast="pokemon">
      <div class="o3-head">
        <span class="title">3D Office</span>
        <span id="o3-counts"></span>
        <button class="btn quiet" id="o3-reset">Reset view</button>
        <a href="/dashboard/mission">Mission Control</a>
      </div>
      <div class="o3-stage" id="o3-stage">
        <canvas id="o3-canvas"></canvas>
        <div class="o3-labels" id="o3-labels"></div>
        <p class="o3-notice" id="o3-notice" role="status">Opening the office…</p>
      </div>
    </div>
    ${THREE_IMPORT_MAP}
    <script src="/assets/agent-panel.js"></script>
    <script type="module" src="/assets/office-3d.js"></script>
  `);
}
