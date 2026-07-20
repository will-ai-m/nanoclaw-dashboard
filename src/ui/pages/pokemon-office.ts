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
        overflow: auto;
        background: #1a1208;
        display: flex;
        align-items: flex-start;
        justify-content: center;
      }
      #office-canvas {
        display: block;
        image-rendering: pixelated;
        image-rendering: crisp-edges;
        max-width: 100%;
        height: auto;
      }
      #no-data-msg {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 16px;
        height: 300px;
        font-family: 'Courier New', monospace;
        color: #b8b080;
        font-size: 13px;
        letter-spacing: 3px;
        width: 100%;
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
        <span id="hdr-time"></span>
        <span id="hdr-uptime"></span>
        <span id="hdr-snap"></span>
      </div>
      <div id="office-canvas-wrap">
        <div id="no-data-msg">
          <span>NO ACTIVE SESSIONS</span>
          <span class="blink">_</span>
        </div>
        <canvas id="office-canvas"></canvas>
      </div>
      <div id="log-strip"></div>
    </div>

    <script>
    (async () => {
      const BG_W = 1408;
      const BG_H = 768;
      const SPR  = 84;        // sprite display size
      const SPR_R = SPR / 2;  // 42

      // ── Room spawn zones (1408×768 display coords) ───────────
      //
      // Derived from exact pixel sampling of the background image.
      //
      // Measured wall positions:
      //   Outer border:      top y=0–31, bot y=750+, left x=0–35, right x=1390+
      //   Corridor walls:    left x=636–675 (dark), carpet x=676–737, right x=738–746
      //   Top/Mid divider:   y=270–284 (bright cream inner wall band)
      //   Mid/Bot divider:   y=508–532
      //
      // Floor extents per room:
      //   Left rooms:  x=36–632
      //   Right rooms: x=746–1389
      //   Top row:     y=32–268
      //   Mid row:     y=286–506
      //   Bot row:     y=532–748
      //
      // Spawn range = floor extent inset by (SPR_R=42 + 10px buffer = 52px)
      //
      const ROOMS = [
        { minX:  88, maxX: 580, minY:  84, maxY: 216 },  // top-left
        { minX: 798, maxX:1337, minY:  84, maxY: 216 },  // top-right
        { minX:  88, maxX: 580, minY: 338, maxY: 454 },  // mid-left
        { minX: 798, maxX:1337, minY: 338, maxY: 454 },  // mid-right
        { minX:  88, maxX: 580, minY: 584, maxY: 696 },  // bot-left
        { minX: 798, maxX:1337, minY: 584, maxY: 696 },  // bot-right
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
      const shuffledRooms   = [...ROOMS].sort(() => Math.random() - 0.5);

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
      ctx.imageSmoothingEnabled = false;
      canvas.width  = BG_W;
      canvas.height = BG_H;

      let sessions = [];  // rendered session objects with spawn pos + pokemon
      let tick = 0;

      // ── Text helpers ─────────────────────────────────────────
      const WRAP_CHARS = 34;
      function wrapText(text, maxLines) {
        if (!text) return [];
        const words = text.split(' ');
        const lines = [];
        let line = '';
        for (const word of words) {
          const candidate = line ? line + ' ' + word : word;
          if (candidate.length > WRAP_CHARS && line) {
            lines.push(line);
            line = word;
            if (lines.length >= maxLines) break;
          } else {
            line = candidate;
          }
        }
        if (line && lines.length < maxLines) lines.push(line);
        // Add ellipsis if text was truncated
        if (lines.length === maxLines && line && !text.endsWith(lines[maxLines - 1])) {
          lines[maxLines - 1] = lines[maxLines - 1].slice(0, WRAP_CHARS - 1) + '…';
        }
        return lines;
      }

      // ── Drawing ───────────────────────────────────────────────
      function drawSession(s) {
        const { cx, cy, pokemon, container_status, destination, last_message } = s;
        const img = pokemon && imgs[pokemon.id];
        const isRunning = container_status === 'running';
        const bob = Math.sin(tick * 0.12) * 3;

        // ── Dialog box above sprite (last message) ──────────────
        if (last_message) {
          const lines = wrapText(last_message, 2);
          const lineH = 13;
          const padX = 8, padY = 5;
          const boxW = 220;
          const boxH = lines.length * lineH + padY * 2;
          const boxX = cx - boxW / 2;
          const arrowTipY = cy - SPR_R + bob - 6;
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
          ctx.font = '9px "Courier New",monospace';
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
        const dotColor = isRunning ? '#48c848' : '#f8c800';
        const dotR = isRunning ? 4 + Math.abs(Math.sin(tick * 0.15)) * 1.5 : 4;
        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.arc(cx - SPR_R + 6, cy - SPR_R + bob + 6, dotR, 0, Math.PI * 2);
        ctx.fill();

        // ── Label below sprite: PokemonName · destination ──────
        const label = (pokemon ? pokemon.name + ' \xb7 ' : '') + destination;
        ctx.font = 'bold 10px "Courier New",monospace';
        ctx.textAlign = 'center';
        const lw = ctx.measureText(label).width + 12;
        const lx = cx - lw / 2;
        const ly = cy + SPR_R + bob + 5;
        ctx.fillStyle = 'rgba(0,0,0,0.75)';
        ctx.fillRect(lx, ly, lw, 15);
        ctx.fillStyle = '#f8f8d8';
        ctx.textBaseline = 'top';
        ctx.fillText(label, cx, ly + 3);
      }

      function updateMovement() {
        for (const s of sessions) {
          if (s.container_status !== 'running') continue;
          if (s.idleFrames > 0) { s.idleFrames--; continue; }
          const dx = s.targetX - s.cx;
          const dy = s.targetY - s.cy;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 2) {
            const room = shuffledRooms[s.roomIdx];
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
        ctx.clearRect(0, 0, BG_W, BG_H);
        if (bgLoaded) {
          ctx.drawImage(bgImg, 0, 0, BG_W, BG_H);
        } else {
          ctx.fillStyle = '#685840';
          ctx.fillRect(0, 0, BG_W, BG_H);
        }
        for (const s of sessions) drawSession(s);
      }

      function loop() { tick++; updateMovement(); draw(); requestAnimationFrame(loop); }

      // ── Data ─────────────────────────────────────────────────
      async function loadData() {
        try {
          const data = await api('/api/pokemon-office');

          const now = new Date();
          document.getElementById('hdr-time').textContent = now.toLocaleTimeString();
          const u = data.uptime || 0;
          document.getElementById('hdr-uptime').textContent =
            'up ' + Math.floor(u / 3600) + 'h ' + Math.floor((u % 3600) / 60) + 'm';
          document.getElementById('hdr-snap').textContent =
            data.timestamp ? 'snap ' + timeAgo(data.timestamp) : '';

          if (!data.sessions || data.sessions.length === 0) {
            sessions = [];
          }

          document.getElementById('no-data-msg').style.display =
            sessions.length === 0 ? 'flex' : 'none';
          canvas.style.display = 'block';

          // Keep existing spawn positions for sessions that haven't changed
          const prevById = Object.fromEntries(sessions.map(s => [s.id, s]));

          sessions = data.sessions.map((s, i) => {
            const prev = prevById[s.id];
            const roomIdx = prev ? prev.roomIdx : i % shuffledRooms.length;
            const room = shuffledRooms[roomIdx];
            const spawnX = randIn(room.minX, room.maxX);
            const spawnY = randIn(room.minY, room.maxY);
            return {
              ...s,
              cx: prev ? prev.cx : spawnX,
              cy: prev ? prev.cy : spawnY,
              targetX: prev ? prev.targetX : spawnX,
              targetY: prev ? prev.targetY : spawnY,
              idleFrames: prev ? prev.idleFrames : 0,
              roomIdx,
              pokemon: prev ? prev.pokemon : shuffledPokemon[i % shuffledPokemon.length],
            };
          });
        } catch {
          document.getElementById('no-data-msg').style.display = 'flex';
        }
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

      setInterval(loadData, 60000);
      setInterval(loadLogs,  5000);
      setInterval(() => {
        document.getElementById('hdr-time').textContent =
          new Date().toLocaleTimeString();
      }, 1000);
    })();
    </script>
  `);
}
