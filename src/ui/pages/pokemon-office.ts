import { layout } from '../layout.js';

export function pokemonOfficePage(): string {
  return layout('Pokemon Office', '/dashboard/pokemon', `
    <style>
      .pokemon-office-wrapper {
        margin: -24px -32px;
        height: 100vh;
        overflow: hidden;
        display: flex;
        flex-direction: column;
      }
      #office-header {
        padding: 10px 20px;
        background: #181010;
        border-bottom: 2px solid #f8f8d8;
        display: flex;
        align-items: center;
        gap: 20px;
        font-family: 'Courier New', monospace;
        font-size: 11px;
        color: #888;
        flex-shrink: 0;
      }
      #office-header .title {
        font-size: 13px;
        font-weight: bold;
        color: #f8f8d8;
        letter-spacing: 3px;
        text-transform: uppercase;
        margin-right: auto;
      }
      #office-canvas-wrap {
        flex: 1;
        min-height: 0;
        position: relative;
        overflow: auto;
        background: #1a1208;
        display: flex;
        align-items: flex-start;
        justify-content: center;
      }
      #office-canvas {
        display: block;
        width: 100%;
        max-width: 1760px;
        aspect-ratio: 1408 / 768;
      }
      #office-header .dot {
        display: inline-block;
        width: 8px;
        height: 8px;
        border-radius: 50%;
        margin-right: 5px;
      }
      #no-data-msg {
        position: absolute;
        inset: 0;
        background: rgba(10,8,8,0.6);
        display: none;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 16px;
        font-family: 'Courier New', monospace;
        color: #f8f8d8;
        font-size: 18px;
        font-weight: bold;
        letter-spacing: 3px;
      }
      @keyframes blink { 0%,100%{opacity:1} 50%{opacity:0} }
      .blink { animation: blink 1s steps(1) infinite; }
      #log-strip {
        height: 90px;
        background: #0a0808;
        border-top: 3px solid #f8f8d8;
        box-shadow: inset 0 0 0 3px #3050c8;
        padding: 6px 14px;
        overflow-y: auto;
        font-family: 'Courier New', monospace;
        font-size: 10px;
        color: #b8b880;
        line-height: 1.7;
        flex-shrink: 0;
      }
      .lsl { white-space: pre-wrap; word-break: break-all; }
    </style>

    <div class="pokemon-office-wrapper">
      <div id="office-header">
        <span class="title">&#9679; Pokemon Office</span>
        <span id="hdr-status"></span>
        <span id="hdr-time"></span>
        <span id="hdr-uptime"></span>
        <span id="hdr-snap"></span>
      </div>
      <div id="office-canvas-wrap">
        <canvas id="office-canvas"></canvas>
        <div id="no-data-msg">
          <span id="no-data-text"></span>
          <span class="blink">_</span>
        </div>
      </div>
      <div id="log-strip"></div>
    </div>

    <script>
    (async () => {
      const BG_W = 1408;
      const BG_H = 768;
      const SPR  = 84;        // sprite display size
      const SPR_R = SPR / 2;  // 42

      // ── Rooms (1408×768, read off the background image) ──────
      //
      // left/right: inner walls, which speech bubbles and labels stay within.
      // min/max:    where the centre of a sprite may stand, clear of walls.
      //
      // Order matters: the first session (working, or most recent) gets the
      // first free room. One room per session; /api/pokemon-office caps at 10.
      const ROOMS = [
        { left:   36, right:  598, minX:  280, maxX:  500, minY: 175, maxY: 205 },  // pool room
        { left: 1092, right: 1373, minX: 1145, maxX: 1325, minY: 430, maxY: 660 },  // open-plan office
        { left:   36, right:  528, minX:   95, maxX:  240, minY: 640, maxY: 665 },  // shop
        { left:  352, right:  598, minX:  400, maxX:  545, minY: 420, maxY: 446 },  // kitchen
        { left:  808, right: 1056, minX:  855, maxX: 1005, minY: 185, maxY: 205 },  // office, top
        { left:   36, right:  317, minX:   85, maxX:  270, minY: 415, maxY: 446 },  // office 3
        { left: 1092, right: 1373, minX: 1145, maxX: 1325, minY: 185, maxY: 210 },  // boss's office
        { left:  808, right: 1056, minX:  855, maxX: 1005, minY: 420, maxY: 446 },  // copy room
        { left:  880, right: 1090, minX:  930, maxX: 1040, minY: 645, maxY: 668 },  // office 5
        { left:  600, right:  808, minX:  680, maxX:  728, minY: 230, maxY: 560 },  // corridor
      ];

      function randIn(min, max) { return Math.round(min + Math.random() * (max - min)); }

      const POKEMON = [
        { id: 25,  name: 'Pikachu'    },
        { id: 4,   name: 'Charmander' },
        { id: 7,   name: 'Squirtle'   },
        { id: 6,   name: 'Charizard'  },
        { id: 9,   name: 'Blastoise'  },
        { id: 3,   name: 'Venusaur'   },
        { id: 1,   name: 'Bulbasaur'  },
        { id: 94,  name: 'Gengar'     },
        { id: 143, name: 'Snorlax'    },
        { id: 151, name: 'Mew'        },
        { id: 113, name: 'Chansey'    },
        { id: 39,  name: 'Jigglypuff' },
        { id: 62,  name: 'Poliwrath'  },
        { id: 65,  name: 'Alakazam'   },
        { id: 68,  name: 'Machamp'    },
        { id: 111, name: 'Rhyhorn'    },
        { id: 149, name: 'Dragonite'  },
      ];

      // Shuffle on page load — re-rolls every refresh
      const shuffledPokemon = [...POKEMON].sort(() => Math.random() - 0.5);

      // Preload sprites (PokeAPI-hosted, keyed by National Pokedex id)
      const imgs = {};
      for (const p of POKEMON) {
        const img = new Image();
        img.src = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/' + p.id + '.png';
        imgs[p.id] = img;
      }

      const bgImg = new Image();
      bgImg.src = '/sprites/bg.png';
      let bgLoaded = false;
      bgImg.onload = () => { bgLoaded = true; };

      const canvas = document.getElementById('office-canvas');
      const ctx = canvas.getContext('2d');

      // Draw in map coordinates but at the screen's own resolution, so text stays sharp.
      function fitCanvas() {
        const width = Math.round((canvas.clientWidth || BG_W) * (window.devicePixelRatio || 1));
        if (canvas.width === width) return;
        canvas.width = width;
        canvas.height = Math.round(width * BG_H / BG_W);
        ctx.setTransform(width / BG_W, 0, 0, width / BG_W, 0, 0);
        ctx.imageSmoothingEnabled = false;
      }

      let sessions = [];  // rendered session objects with spawn pos + pokemon
      let tick = 0;

      const STATUS = {
        running: { color: '#48c848', text: 'working' },
        idle:    { color: '#f8c800', text: 'idle' },
        stopped: { color: '#8890a0', text: 'asleep' },
      };
      function statusOf(s) { return STATUS[s.container_status] || STATUS.stopped; }

      // ── Text helpers ─────────────────────────────────────────
      function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

      function clip(text, maxW) {
        if (ctx.measureText(text).width <= maxW) return text;
        while (text && ctx.measureText(text + '…').width > maxW) text = text.slice(0, -1);
        return text.trimEnd() + '…';
      }

      // Uses the current ctx.font
      function wrapText(text, maxW, maxLines) {
        const words = text.split(' ');
        const lines = [];
        while (words.length && lines.length < maxLines) {
          let line = words.shift();
          while (words.length && ctx.measureText(line + ' ' + words[0]).width <= maxW) line += ' ' + words.shift();
          if (words.length && lines.length === maxLines - 1) line += ' ' + words.join(' ');
          lines.push(clip(line, maxW));
          if (lines.length === maxLines) break;
        }
        return lines;
      }

      // ── Drawing ───────────────────────────────────────────────
      function drawSession(s) {
        const { cx, cy, pokemon, last_message } = s;
        const room = ROOMS[s.roomIdx];
        const img = pokemon && imgs[pokemon.id];
        const isRunning = s.container_status === 'running';
        const isAsleep = statusOf(s) === STATUS.stopped;
        const bob = Math.sin(tick * (isAsleep ? 0.04 : 0.12)) * (isAsleep ? 1.5 : 3);

        // ── Dialog box above sprite (last message) ──────────────
        if (last_message) {
          const lineH = 14;
          const padX = 9, padY = 8;
          const boxW = Math.min(236, room.right - room.left - 8);
          ctx.font = '11px "Courier New",monospace';
          const lines = wrapText(last_message, boxW - padX * 2, 3);
          const boxH = lines.length * lineH + padY * 2 - 2;
          const boxX = clamp(cx - boxW / 2, room.left + 4, room.right - 4 - boxW);
          const arrowTipY = cy - SPR_R + bob - 2;
          const boxY = arrowTipY - boxH - 8;

          // Box background
          ctx.fillStyle = 'rgba(10,8,8,0.88)';
          ctx.fillRect(boxX, boxY, boxW, boxH);
          // Box border (Gen 1 double-border style)
          ctx.strokeStyle = '#f8f8d8';
          ctx.lineWidth = 2;
          ctx.strokeRect(boxX, boxY, boxW, boxH);
          ctx.strokeStyle = '#3050c8';
          ctx.lineWidth = 1;
          ctx.strokeRect(boxX + 3, boxY + 3, boxW - 6, boxH - 6);

          // Arrow triangle pointing down to sprite
          ctx.fillStyle = 'rgba(10,8,8,0.88)';
          ctx.beginPath();
          ctx.moveTo(cx - 6, boxY + boxH);
          ctx.lineTo(cx + 6, boxY + boxH);
          ctx.lineTo(cx, arrowTipY);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#f8f8d8';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(cx - 6, boxY + boxH);
          ctx.lineTo(cx, arrowTipY);
          ctx.moveTo(cx + 6, boxY + boxH);
          ctx.lineTo(cx, arrowTipY);
          ctx.stroke();

          // Text
          ctx.fillStyle = '#f8f8d8';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'top';
          for (let i = 0; i < lines.length; i++) {
            ctx.fillText(lines[i], boxX + padX, boxY + padY + i * lineH);
          }
        }

        // ── Pokemon sprite ─────────────────────────────────────
        if (img && img.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, cx - SPR_R, cy - SPR_R + bob, SPR, SPR);
        }

        // ── Status dot (top-left corner of sprite) ─────────────
        const dotR = isRunning ? 4 + Math.abs(Math.sin(tick * 0.15)) * 1.5 : 4;
        ctx.fillStyle = statusOf(s).color;
        ctx.beginPath();
        ctx.arc(cx - SPR_R + 6, cy - SPR_R + bob + 6, dotR, 0, Math.PI * 2);
        ctx.fill();

        // ── Zzz for sleeping sessions ──────────────────────────
        if (isAsleep) {
          const phase = Math.floor(tick / 40) % 4;
          ctx.fillStyle = '#e8ecff';
          ctx.strokeStyle = 'rgba(0,0,0,0.8)';
          ctx.lineWidth = 3;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          for (let i = 0; i < phase; i++) {
            ctx.font = 'bold ' + (10 + i * 3) + 'px "Courier New",monospace';
            const zx = cx + SPR_R - 14 + i * 9;
            const zy = cy - 12 - i * 9;
            ctx.strokeText('z', zx, zy);
            ctx.fillText('z', zx, zy);
          }
        }

        // ── Labels below sprite: session, then Pokemon · status ─
        const maxW = room.right - room.left - 8;
        const ly = cy + SPR_R + bob + 2;
        const since = isRunning ? '' : ' ' + timeAgo(s.last_active);
        drawLabel((s.kind === 'task' ? '\u23F0 ' : '') + s.label, 'bold 12px', '#f8f8d8', cx, ly, 17, room, maxW);
        drawLabel(
          (pokemon ? pokemon.name + ' \xb7 ' : '') + statusOf(s).text + since,
          '10px', '#b8c0d8', cx, ly + 17, 14, room, maxW,
        );
      }

      function drawLabel(text, font, color, cx, y, h, room, maxW) {
        ctx.font = font + ' "Courier New",monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        text = clip(text, maxW - 12);
        const w = ctx.measureText(text).width + 12;
        const x = clamp(cx, room.left + 4 + w / 2, room.right - 4 - w / 2);
        ctx.fillStyle = 'rgba(0,0,0,0.78)';
        ctx.fillRect(x - w / 2, y, w, h);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y + h / 2 + 1);
      }

      function updateMovement() {
        for (const s of sessions) {
          if (s.container_status !== 'running') continue;
          if (s.idleFrames > 0) { s.idleFrames--; continue; }
          const dx = s.targetX - s.cx;
          const dy = s.targetY - s.cy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 2) {
            const room = ROOMS[s.roomIdx];
            s.targetX = randIn(room.minX, room.maxX);
            s.targetY = randIn(room.minY, room.maxY);
            s.idleFrames = randIn(30, 90);
          } else {
            s.cx += dx / dist;
            s.cy += dy / dist;
          }
        }
      }

      function draw() {
        fitCanvas();
        ctx.clearRect(0, 0, BG_W, BG_H);
        if (bgLoaded) {
          ctx.drawImage(bgImg, 0, 0, BG_W, BG_H);
        } else {
          ctx.fillStyle = '#685840';
          ctx.fillRect(0, 0, BG_W, BG_H);
        }
        // Back to front, so nearer Pokemon overlap the ones behind
        for (const s of [...sessions].sort((a, b) => a.cy - b.cy)) drawSession(s);
      }

      function loop() { tick++; updateMovement(); draw(); requestAnimationFrame(loop); }

      // ── Data ─────────────────────────────────────────────────
      async function loadData() {
        try {
          const data = await api('/api/pokemon-office');

          const now = new Date();
          document.getElementById('hdr-time').textContent = now.toLocaleTimeString();
          document.getElementById('hdr-uptime').textContent = 'up ' + formatUptime(data.uptime || 0);
          document.getElementById('hdr-snap').textContent =
            data.timestamp ? 'snap ' + timeAgo(data.timestamp) : '';

          const count = (text) => data.sessions.filter((s) => statusOf(s).text === text).length;
          document.getElementById('hdr-status').innerHTML =
            Object.values(STATUS).map((st) =>
              '<span class="dot" style="background:' + st.color + '"></span>' + count(st.text) + ' ' + st.text
            ).join(' &nbsp; ') +
            (data.total > data.sessions.length ? ' &nbsp; +' + (data.total - data.sessions.length) + ' not shown' : '');

          // Sessions already in the office keep their room, spot and Pokemon;
          // new ones get whatever is free.
          const prevById = new Map(sessions.map((s) => [s.id, s]));
          const staying = data.sessions.map((s) => prevById.get(s.id)).filter(Boolean);
          const usedRooms = new Set(staying.map((s) => s.roomIdx));
          const usedPokemon = new Set(staying.map((s) => s.pokemon));

          sessions = data.sessions.slice(0, ROOMS.length).map((s) => {
            const prev = prevById.get(s.id);
            if (prev) return { ...prev, ...s };
            const roomIdx = ROOMS.findIndex((_, i) => !usedRooms.has(i));
            const pokemon = shuffledPokemon.find((p) => !usedPokemon.has(p));
            usedRooms.add(roomIdx);
            usedPokemon.add(pokemon);
            const room = ROOMS[roomIdx];
            const cx = randIn(room.minX, room.maxX);
            const cy = randIn(room.minY, room.maxY);
            return { ...s, cx, cy, targetX: cx, targetY: cy, idleFrames: 0, roomIdx, pokemon };
          });
          showNotice(sessions.length === 0 ? 'NO ACTIVE SESSIONS' : '');
        } catch {
          showNotice('WAITING FOR NANOCLAW');
        }
      }

      function showNotice(text) {
        document.getElementById('no-data-text').textContent = text;
        document.getElementById('no-data-msg').style.display = text ? 'flex' : 'none';
      }

      // ── Logs ─────────────────────────────────────────────────
      async function loadLogs() {
        try {
          const data = await api('/api/logs/recent');
          const strip = document.getElementById('log-strip');
          strip.innerHTML = data.lines.map(l =>
            '<div class="lsl">' + esc(l) + '</div>'
          ).join('');
          strip.scrollTop = strip.scrollHeight;
        } catch { /* ignore */ }
      }

      // ── Init ─────────────────────────────────────────────────
      await loadData();
      await loadLogs();
      loop();

      setInterval(loadData, 10000);
      setInterval(loadLogs,  5000);
      setInterval(() => {
        document.getElementById('hdr-time').textContent =
          new Date().toLocaleTimeString();
      }, 1000);
    })();
    </script>
  `);
}
