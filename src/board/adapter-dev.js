// Local preview: dev/serve.mjs serves files from the data folder; nothing reaches Gmail.
window.LabelboardAPI = {
  load: function () {
    return fetch('/api/state').then(function (r) { if (!r.ok) throw new Error(r.statusText); return r.json(); });
  },
  saveConfig: function (config) {
    return fetch('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config, null, 1) })
      .then(function (r) { if (!r.ok) throw new Error(r.statusText); });
  },
  // Today on the data folder's files: the server's own patch (Sync.actOn), without Gmail. In the demo, a thread you opened counts as answered.
  act: function (ops) {
    return fetch('/api/act', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ops) }).then(function (r) { if (!r.ok) throw new Error(r.statusText); });
  },
  check: function (ids) {
    return fetch('/api/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ids) })
      .then(function (r) { if (!r.ok) throw new Error(r.statusText); return r.json(); });
  },
  counts: function () {
    return fetch('/api/counts').then(function (r) { if (!r.ok) throw new Error(r.statusText); return r.json(); });
  },
  // The Sheet for Claude as claude-sheet.json in the data folder: edit its Claude cells there to play Claude.
  claudeSheet: function (rows) {
    return fetch('/api/claude-sheet', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rows) })
      .then(function (r) { if (!r.ok) throw new Error(r.statusText); return r.json(); });
  },
  claudeSheetOff: function () { return fetch('/api/claude-sheet-off', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(function () { return true; }); },
  // Undo on the data folder's files (record.json), in one go: the server's plan, without Gmail.
  undo: function (kind, keep, onProgress) {
    if (onProgress) onProgress({ done: 0, total: 1, text: kind === 'all' ? 'Removing what Labelboard made…' : 'Undoing the Apply…' });
    return fetch('/api/undo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: kind, keep: keep || [] }) })
      .then(function (r) { return r.ok ? r.json() : r.text().then(function (t) { throw new Error(t || r.statusText); }); });
  },
};
