// The clickable demo: the made-up mailbox (dev/demo.mjs) in memory, on a page with no server. Nothing is sent or kept: a reload
// starts over. Built by `node dev/serve.mjs <data folder> --out <folder>`, which writes this page and its demo.json.
(function () {
  'use strict';
  var st = null, Y = window.LabelboardSync;
  var copy = function (x) { return JSON.parse(JSON.stringify(x)); };
  var each = function (fn) { st.snapshot.threads.concat(st.recent ? st.recent.threads : []).forEach(fn); };
  var keep = function (r) { st.snapshot = r.snapshot; st.recent = r.recent; };
  // The mailbox reads as if Labelboard had read it two minutes ago, whenever the page opens.
  function fresh() {
    var by = Date.now() - 12e4 - Date.parse(st.snapshot.generatedAt), move = function (iso) { return new Date(Date.parse(iso) + by).toISOString(); };
    st.snapshot.generatedAt = move(st.snapshot.generatedAt);
    each(function (t) { t.date = move(t.date); (t.msgs || []).forEach(function (m) { m[0] += Math.round(by / 1000); }); });
  }
  window.LabelboardAPI = {
    load: function () {
      if (st) return Promise.resolve(copy(st));
      return fetch('demo.json').then(function (r) { if (!r.ok) throw new Error(r.statusText); return r.json(); }).then(function (d) { st = d; fresh(); return copy(st); });
    },
    saveConfig: function (config) { st.config = copy(config); return Promise.resolve(); },
    act: function (ops) { keep(Y.actOn(st.snapshot, st.recent, Y.actOps(ops))); return Promise.resolve(); },
    // A thread you opened comes back answered, as the local preview does it (dev/serve.mjs).
    check: function (ids) {
      var now = Date.now(), recs = [];
      each(function (t) {
        if (ids.indexOf(t.id) < 0) return;
        recs.push(Object.assign({}, t, { date: new Date(now).toISOString(), count: t.count + 1, msgs: (t.msgs || []).concat([[Math.round(now / 1000), 1]]), snippet: 'Thanks, that works for me.', labels: t.labels.filter(function (l) { return l !== 'UNREAD' && l !== 'SENT'; }).concat('SENT') }));
      });
      keep(Y.patchThreads(st.snapshot, st.recent, recs, [])); return Promise.resolve({ threads: copy(recs), gone: [] });
    },
    counts: function () { return Promise.resolve(copy(st.counts)); },
  };
  var hide, say = function (text) {
    var el = document.getElementById('toast'); document.getElementById('toast-text').textContent = text; document.getElementById('toast-act').hidden = true;
    el.classList.add('show'); clearTimeout(hide); hide = setTimeout(function () { el.classList.remove('show'); }, 4000);
  };
  // A made-up thread isn't in anybody's Gmail: its link stays here, and Today sees you come back from it.
  var away = function (today) {
    if (today) setTimeout(function () { document.dispatchEvent(new Event('visibilitychange')); }, 700); else say('A made-up thread. On your own board this opens it in Gmail.');
  };
  var click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download')) setTimeout(say, 0, 'The demo saves no files. Your own board downloads this one.'); else click.call(this); };
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="https://mail.google.com/"]'); if (!a) return;
    e.preventDefault(); away(a.dataset.td === 'went');
  }, true);
  window.open = function () { away(true); return null; };
})();
