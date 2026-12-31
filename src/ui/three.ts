/**
 * three.js comes from a CDN, like the Pokemon sprites. Pages hold the dashboard's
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

/** Goes before the first module script of a page that draws in 3D. */
export const THREE_IMPORT_MAP = `<script type="importmap">${JSON.stringify(IMPORT_MAP)}</script>`;
