import { layout } from '../layout.js';

export function messagesPage(): string {
  return layout('Messages', '/dashboard/messages', `
    <h2 class="page-title">Messages</h2>
    <div id="selector" style="margin-bottom:16px">
      <span style="color:#888;font-size:13px">Select a session from the </span>
      <a href="/dashboard/sessions">Sessions page</a>
      <span style="color:#888;font-size:13px"> to view messages, or use query params: ?agentGroupId=X&sessionId=Y</span>
    </div>
    <div id="content"></div>
    <script>
    (async () => {
      const params = new URLSearchParams(location.search);
      const agentGroupId = params.get('agentGroupId');
      const sessionId = params.get('sessionId');

      if (!agentGroupId || !sessionId) {
        // Load session list for quick selection
        try {
          const sessions = await api('/api/sessions');
          const active = sessions.filter(s => s.status === 'active');
          if (active.length > 0) {
            let html = '<h3 class="section-title">Active Sessions</h3><table><tr><th>Agent</th><th>Type</th><th>Session</th><th>Last Active</th><th></th></tr>';
            for (const s of active) {
              html += '<tr><td>' + esc(s.agent_label) + '</td>' +
                '<td>' + kindBadge(s.kind) + '</td>' +
                '<td>' + esc(s.label) + '</td>' +
                '<td>' + timeAgo(s.last_active) + '</td>' +
                '<td><a href="/dashboard/messages?agentGroupId=' + esc(s.agent_group_id) + '&sessionId=' + esc(s.id) + '">View messages</a></td></tr>';
            }
            html += '</table>';
            document.getElementById('content').innerHTML = html;
          }
        } catch (e) {}
        return;
      }

      document.getElementById('selector').innerHTML =
        '<a href="/dashboard/messages">&larr; Back</a> ' +
        '<span style="color:#666;font-size:12px">Session: ' + esc(sessionId) + '</span>';

      document.getElementById('content').innerHTML = '<div class="loading">Loading messages...</div>';

      try {
        const [data, sessions] = await Promise.all([
          api('/api/messages?agentGroupId=' + encodeURIComponent(agentGroupId) + '&sessionId=' + encodeURIComponent(sessionId)),
          api('/api/sessions'),
        ]);
        const session = sessions.find(s => s.id === sessionId);
        if (session) {
          document.getElementById('selector').innerHTML =
            '<a href="/dashboard/messages">&larr; Back</a> &nbsp; ' + kindBadge(session.kind) + ' ' + esc(session.label) +
            ' <span style="color:#666;font-size:12px">' + esc(session.agent_label) + ' &middot; ' + esc(sessionId) + '</span>';
        }

        // Interleave inbound and outbound by timestamp
        const all = [
          ...data.inbound.map(m => ({ ...m, direction: 'inbound' })),
          ...data.outbound.map(m => ({ ...m, direction: 'outbound' })),
        ].sort((a, b) => parseTime(a.timestamp) - parseTime(b.timestamp));

        if (all.length === 0) {
          document.getElementById('content').innerHTML = '<div class="loading">No messages in this session</div>';
          return;
        }

        let html = '<table><tr><th>Time</th><th>Direction</th><th>Kind</th><th>Content</th></tr>';
        for (const m of all) {
          const dirBadge = m.direction === 'inbound' ? badge('IN', 'blue') : badge('OUT', 'green');
          const content = describe(m);
          // Host commands and echoes of other sessions' posts are not part of the conversation
          const quiet = m.kind === 'system' || content.echo;

          html += '<tr' + (quiet ? ' style="opacity:0.5"' : '') + '>' +
            '<td style="white-space:nowrap;font-size:12px;color:#888" title="' + esc(m.timestamp || '') + '">' + esc(localTime(m.timestamp)) + '</td>' +
            '<td>' + dirBadge + '</td>' +
            '<td style="font-size:12px;white-space:nowrap">' + esc(content.echo ? 'echo' : m.kind || '') + '</td>' +
            '<td style="font-size:12px;max-width:500px;overflow:hidden;text-overflow:ellipsis">' + esc(content.text) + '</td>' +
            '</tr>';
        }
        html += '</table>';
        document.getElementById('content').innerHTML = html;
      } catch (e) {
        document.getElementById('content').innerHTML = '<div class="loading">Error: ' + esc(e.message) + '</div>';
      }
    })();

    function describe(m) {
      let c;
      try { c = JSON.parse(m.content); } catch { return { text: String(m.content || '').slice(0, 300) }; }
      if (!c || typeof c !== 'object') return { text: String(c) };
      const sender = c.sender || c.senderName;
      const files = c.files && c.files.length ? ' [' + c.files.length + ' file' + (c.files.length > 1 ? 's' : '') + ']' : '';
      if (c.text || files) return { text: (sender ? sender + ': ' : '') + (c.text || '') + files, echo: !!c.echo };
      if (c.superseded) return { text: '(finished run, prompt cleared by NanoClaw)' };
      if (c.prompt) return { text: c.prompt };
      if (c.operation === 'reaction') return { text: 'reacted ' + (c.emoji || '') };
      if (c.type === 'cli_response') return { text: 'ncl response: ' + (c.frame && c.frame.ok ? 'ok' : 'error') };
      if (c.command) return { text: 'ncl ' + c.command + ' ' + JSON.stringify(c.args || {}).slice(0, 200) };
      if (c.action) return { text: c.action + (c.taskId ? ' ' + c.taskId : '') };
      return { text: JSON.stringify(c).slice(0, 300) };
    }
    </script>
  `);
}
