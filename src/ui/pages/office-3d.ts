import { layout } from '../layout.js';

/**
 * three.js comes from a CDN, like the sprites. The page holds the dashboard's
 * token, so versions are pinned and checked against their published hashes.
 */
const THREE = 'https://cdn.jsdelivr.net/npm/three@0.183.2/';
const IMPORT_MAP = {
  imports: {
    three: THREE + 'build/three.module.min.js',
    'three/addons/controls/OrbitControls.js': THREE + 'examples/jsm/controls/OrbitControls.js',
  },
  integrity: {
    [THREE + 'build/three.module.min.js']: 'sha256-CmHJXxTg+gFbMINHXHNCTzYOX29bdMKCtQ/bwvTCKPw=',
    [THREE + 'build/three.core.min.js']: 'sha256-CpwvBnLHuNmTunY55xkZ2xgcpQyd/5nHhHbT4ZBXypw=',
    [THREE + 'examples/jsm/controls/OrbitControls.js']: 'sha256-CWc7mXhkuAkZQ9JnNjfA8x989n2u3dCQL86b8Jio0JM=',
  },
};

/** Styles and scripts live in public/assets; this is the frame they fill. */
export function office3dPage(): string {
  return layout('3D Office', '/dashboard/office-3d', `
    <link rel="stylesheet" href="/assets/mission.css">
    <link rel="stylesheet" href="/assets/office-3d.css">
    <div class="o3">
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
    <script type="importmap">${JSON.stringify(IMPORT_MAP)}</script>
    <script src="/assets/agent-panel.js"></script>
    <script type="module" src="/assets/office-3d.js"></script>
  `);
}
