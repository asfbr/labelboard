/* Labelboard Today: the few threads to answer first, as a list you can finish. One is open at a time, with what to do
   about it: reply in Gmail, done (archived and read) or later. Beside it: what came in, who owes you an answer, automated
   mail to clear. Every change shows at once, reaches Gmail behind it (send) and can be undone. */
window.LabelboardToday = function (ctx) {
  'use strict';
  var S = ctx.S, R = window.LabelboardRules, I = window.LabelboardInsights, Y = window.LabelboardSync, $ = ctx.$, h = ctx.h, fmt = ctx.fmt, plural = ctx.plural;
  var D = null, open = null, menu = null, went = {}, queue = [], sending = false, last = null, popped = null, unread = {}; // popped: the pip that just filled. unread: what Done took off a thread, for Put back
  var one = function (n, a, b) { return n === 1 ? a : b; };
  var colorOf = function (id) { var b = ctx.bucket(id); return ctx.bandOf(b) || (b && b.id !== 'unsorted' ? 'var(--muted)' : 'var(--hatch)'); };
  var svg = function (d, n) { return '<svg width="' + (n || 16) + '" height="' + (n || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
  var CHECK = '<path d="M5 12.5l4.5 4.5L19 7.5"/>', CLOCK = '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>', OUT = '<path d="M9 7h8v8M17 7L7 17"/>';

  // ---------- numbers ----------
  // A day runs to 4 am, so a late night still finishes the same list.
  function dayKey(ms) { var d = new Date(ms - 4 * 36e5), two = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); }
  function size() { return Number(ctx.ui().daySize) || 7; }
  function all() { return S.snapshot.threads.concat(S.recent ? S.recent.threads : []); }
  function data() {
    var now = Date.now(), u = ctx.ui(), o = ctx.prioOpts(), pr = I.priorities(S.snapshot, S.built, S.config, now, o), since = ctx.since();
    var d = I.desk(pr.waiting, S.mail, u.day, dayKey(now), Date.parse(S.snapshot.generatedAt), size());
    u.day = d.day; // saved with the next thing you do: drawing alone must not write an old tab's settings over newer ones
    d.waiting = pr.waiting; d.live = d.rows.filter(function (r) { return r.w; }); d.over = d.rows.filter(function (r) { return !r.w; });
    d.since = since && since < Date.parse(S.snapshot.generatedAt) ? since : now - 864e5; // first visit, or nothing read since: the last day
    d.news = I.news(S.mail, S.built, S.config, d.since);
    d.owed = I.owed(all(), S.config, now, o.hidden);
    d.sweep = I.sweep(S.snapshot, S.built, S.config, now);
    return d;
  }

  // ---------- words ----------
  function name(t) { return t.fromName || t.from; }
  function subj(t) { return t.subject || '(no subject)'; }
  function waited(n) { return n < 1 ? 'Came in today' : n < 2 ? 'Waiting since yesterday' : 'Waiting ' + n + ' days'; }
  function short(n) { return n < 1 ? 'today' : n < 100 ? n + ' d' : Math.round(n / 30) + ' mo'; }
  var WHY = {
    back: function () { return 'You put this off until now'; }, star: function () { return 'You starred it'; },
    again: function (w) { return (w.t.msgs || []).some(function (m) { return m[1]; }) ? w.n + ' messages since your last one' : w.n + ' messages, no answer yet'; },
    asks: function () { return 'Asks you something'; }, important: function () { return 'Gmail marks it important'; }, cc: function () { return 'You\'re not in To or Cc'; },
  };
  function why(w) { return w.why.filter(function (k) { return WHY[k]; }).slice(0, 3).map(function (k) { return WHY[k](w); }).concat(waited(w.days)); }
  function sinceWord(at) {
    var n = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5);
    return n < 1 ? 'since earlier today' : n < 2 ? 'since yesterday' : n < 7 ? 'since ' + new Date(at).toLocaleDateString('en-US', { weekday: 'long' }) : 'since ' + new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  function chip(id) { var b = ctx.bucket(id); return ctx.labelChip(b, null, b && b.name) || '<span class="td-nochip">' + h(b ? b.name : 'Unsorted') + '</span>'; }

  // ---------- the list ----------
  function headHtml(d) {
    var n = d.rows.length, s = d.left ? (d.left < n ? fmt(d.left) + ' left today' : fmt(d.left) + ' to answer today') : n ? 'That\'s today.' : 'Nothing waits on you.';
    return '<header class="td-head"><p class="td-date">' + h(new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })) + '</p><h2 class="td-h" id="td-h" tabindex="-1">' + h(s) + '</h2>' +
      (n ? '<ol class="td-pips" aria-label="' + h(fmt(n - d.left) + ' of ' + fmt(n) + ' cleared today') + '">' + d.rows.map(function (r) {
        return '<li style="--band:' + colorOf(place(r)) + '" class="' + (r.w ? r.id === open ? 'here' : '' : 'full' + (r.id === popped ? ' pop' : '')) + '"><button type="button" tabindex="-1" data-td="open" data-id="' + h(r.id) + '" title="' + h(name(r.t) + ': ' + subj(r.t)) + '"' + (r.w ? '' : ' disabled') + '></button></li>';
      }).join('') + '</ol>' : '') + '</header>';
  }
  function place(r) { return r.w ? r.w.bucket : R.threadPlace(r.t, S.built, S.config).bucket; }
  function openHtml(r) {
    var t = r.t, w = r.w, url = h(ctx.threadUrl(t.id));
    return '<li class="td-card" data-id="' + h(r.id) + '" style="--band:' + colorOf(w.bucket) + '" tabindex="-1" aria-label="' + h(subj(t) + ', from ' + name(t)) + '"><p class="td-who"><b>' + h(name(t)) + '</b>' + chip(w.bucket) +
      (w.title && w.title !== name(t) ? '<button type="button" class="linkish td-from" data-td="card" data-key="' + h(w.card) + '">' + h(w.title) + '</button>' : '') + '</p>' +
      '<h3 class="td-subj"><a href="' + url + '" target="_blank" rel="noopener" data-td="went">' + h(subj(t)) + '</a></h3>' + (t.snippet ? '<p class="td-snip">' + h(decode(t.snippet)) + '</p>' : '') +
      '<p class="td-why">' + why(w).map(function (x, i) { return '<span' + (/^You put|^You starred|messages|^Asks/.test(x) ? ' class="hot"' : '') + '>' + h(x) + '</span>'; }).join('') + '</p>' +
      '<div class="td-acts"><a class="btn primary big" href="' + url + '" target="_blank" rel="noopener" data-td="went">' + svg(OUT) + 'Reply in Gmail <kbd>R</kbd></a>' +
      '<button type="button" class="btn big" data-td="done" title="Archives it and marks it read">' + svg(CHECK) + 'Done <kbd>E</kbd></button>' +
      '<span class="td-later"><button type="button" class="btn big" data-td="later" aria-haspopup="menu" aria-expanded="' + (menu === r.id) + '">' + svg(CLOCK) + 'Later <kbd>L</kbd></button>' + (menu === r.id ? menuHtml() : '') + '</span></div></li>';
  }
  // Gmail's snippets come with a few HTML entities in them
  function decode(s) { return String(s).replace(/&(amp|lt|gt|quot|#39);/g, function (m, k) { return { amp: '&', lt: '<', gt: '>', quot: '"', '#39': '\'' }[k]; }); }
  function rowHtml(r) {
    var t = r.t;
    return '<li class="td-row" data-id="' + h(r.id) + '" style="--band:' + colorOf(r.w.bucket) + '"><button type="button" class="td-open" data-td="open" aria-expanded="false"><b>' + h(name(t)) + '</b><span class="td-s">' + h(subj(t)) + '</span><span class="td-d">' + h(short(r.w.days)) + '</span></button>' +
      '<span class="td-quick"><button type="button" data-td="done" title="Done: archives it and marks it read" aria-label="' + h('Done: ' + subj(t)) + '">' + svg(CHECK) + '</button></span></li>';
  }
  var SAID = { answered: 'Answered', done: 'Done', later: 'Later' };
  function overHtml(r) {
    var t = r.t, u = ctx.ui().later || {}, k = r.done, when = k === 'later' && u[r.id] ? 'Back ' + dayWord(Date.parse(u[r.id].u)) : k === 'later' ? 'When they write again' : SAID[k];
    return '<li class="td-row over" data-id="' + h(r.id) + '" style="--band:' + colorOf(place(r)) + '"><span class="td-open"><b>' + h(name(t)) + '</b><span class="td-s">' + h(subj(t)) + '</span><span class="td-d">' + h(when) + '</span></span>' +
      (k === 'answered' ? '' : '<button type="button" class="linkish td-back" data-td="back" aria-label="' + h('Put back: ' + subj(t)) + '">Put back</button>') + '</li>';
  }
  function listHtml(d) {
    var more = d.more.length, out = '';
    if (d.live.length) out += '<ul class="td-list">' + d.live.map(function (r) { return r.id === open ? openHtml(r) : rowHtml(r); }).join('') + '</ul>';
    else out += '<div class="td-fin">' + (d.rows.length ? '<p>' + ['answered', 'done', 'later'].map(function (k) { var n = d.over.filter(function (r) { return r.done === k; }).length; return n ? '<span><b>' + fmt(n) + '</b> ' + { answered: 'answered', done: 'done', later: 'for later' }[k] + '</span>' : ''; }).join('') + '</p>' : '') +
      '<p class="td-rest">' + (more ? plural(more, 'older thread') + ' can wait until tomorrow\'s list.' : 'Every thread from people in your inbox has your answer last.') + '</p>' +
      ((S.config.auto || {}).note ? '' : '<p class="td-offer">On weekdays this list can come to you, as one note in your own inbox. <button type="button" class="linkish" data-open-settings="auto">Set up the morning note</button></p>') + '</div>';
    if (more) out += '<p class="td-more"><button type="button" class="btn" data-td="more">' + (more < 5 ? 'The last ' + fmt(more) : 'Five more') + '</button><span>' + (d.live.length ? plural(more, 'older thread') + ' can wait. ' : '') + '<button type="button" class="linkish" data-goto="priorities">See them all</button></span></p>';
    if (d.over.length) out += '<h3 class="td-sub">Cleared today</h3><ul class="td-list">' + d.over.map(overHtml).join('') + '</ul>';
    return out;
  }

  // ---------- later ----------
  function at7(days) { var d = new Date(); if (d.getHours() < 4) d.setDate(d.getDate() - 1); d.setDate(d.getDate() + days); d.setHours(7, 0, 0, 0); return d; }
  function dayWord(ms) { var n = Math.round((new Date(ms).setHours(12) - new Date().setHours(12, 0, 0, 0)) / 864e5); return n < 1 ? 'this morning' : n < 2 ? 'tomorrow' : n < 7 ? new Date(ms).toLocaleDateString('en-US', { weekday: 'long' }) : new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); }
  function laters() {
    var dow = at7(0).getDay(), mon = (8 - dow) % 7 || 7, L = [['Tomorrow', at7(1)], [mon === 1 ? 'Wednesday' : 'Monday', at7(mon === 1 ? 3 : mon)], ['In two weeks', at7(14)]];
    return L.map(function (x) { return { text: x[0], until: x[1].toISOString(), hint: x[1].toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) }; }).concat({ text: 'When they write again', until: null, hint: '' });
  }
  function menuHtml() {
    return '<span class="td-menu" role="menu" aria-label="Off your list until">' + laters().map(function (l, i) {
      return '<button type="button" role="menuitem" data-td="until" data-i="' + i + '"><kbd>' + (i + 1) + '</kbd>' + h(l.text) + '<small>' + h(l.hint) + '</small></button>';
    }).join('') + '</span>';
  }

  // ---------- beside the list ----------
  function sideHtml(d) {
    var tri = ctx.triage(), pend = (S.fs && S.fs.pending || 0) + S.st.apply.threads, out = '';
    var n = d.news; // what came in
    out += '<section class="td-side"><h3>' + (n.n ? plural(n.n, 'thread') + ' came in ' : 'No new mail ') + h(sinceWord(d.since)) + '</h3>' + (n.n ? '<p class="note">' + (n.n - n.stay ? fmt(n.n - n.stay) + ' skipped or already left your inbox.' : 'All of it is in your inbox.') + '</p><ul class="td-cols">' + n.cols.slice(0, 6).map(function (c) {
      var b = ctx.bucket(c.id) || {}, t = c.latest[0];
      return '<li><button type="button" data-col="' + h(c.id) + '" title="' + h('Open ' + (b.name || 'Unsorted') + ' on the board') + '"><i style="background:' + colorOf(c.id) + '"></i><b>' + h(b.name || 'Unsorted') + '</b><span>' + h(name(t) + ': ' + subj(t)) + '</span><em>' + fmt(c.n) + '</em></button></li>';
    }).join('') + '</ul>' : '') + '</section>';
    if (d.owed.length) out += '<section class="td-side"><h3>You\'re waiting for ' + plural(d.owed.length, 'answer') + '</h3><ul class="td-owed">' + d.owed.slice(0, S.moreOwed ? 30 : d.owed.length > 5 ? 4 : 5).map(function (o) {
      return '<li data-id="' + h(o.t.id) + '"><a href="' + h(ctx.threadUrl(o.t.id, o.t.labels.indexOf('INBOX') < 0)) + '" target="_blank" rel="noopener"><b>' + h(o.name || o.who) + '</b><span>' + h(subj(o.t)) + '</span></a><em>' + h(o.days + ' d') + '</em>' +
        '<button type="button" class="td-x" data-td="drop" title="Take it off this list until something new comes in" aria-label="' + h('Take off this list: ' + subj(o.t)) + '">' + svg('<path d="M7 7l10 10M17 7L7 17"/>', 14) + '</button></li>';
    }).join('') + '</ul>' + (d.owed.length > 5 ? '<button type="button" class="linkish" data-td="owed">' + (S.moreOwed ? 'Show fewer' : 'Show all ' + fmt(d.owed.length)) + '</button>' : '') + '</section>';
    if (d.sweep.n > 2) { // automated mail to clear
      var ss = d.sweep.rows, max = ss[0].ids.length;
      out += '<section class="td-side"><h3>' + fmt(d.sweep.n) + ' automated threads sit in your inbox</h3><ul class="td-sweep">' + ss.slice(0, 5).map(function (r, i) {
        return '<li><span class="td-sw"><b>' + h(r.title) + '</b><i style="width:' + (100 * r.ids.length / max).toFixed(1) + '%;background:' + colorOf(r.bucket) + '"></i></span><button type="button" class="btn small" data-td="sweep" data-i="' + i + '" title="' + h('Archives them. Latest: ' + subj(r.last)) + '">Archive ' + fmt(r.ids.length) + '</button></li>';
      }).join('') + '</ul><p class="note">Starred mail and anything from the last day stays. <button type="button" class="linkish" data-td="sweepall">Archive all ' + fmt(d.sweep.n) + '</button></p></section>';
    }
    if (tri.unsorted || pend) out += '<section class="td-side quiet"><h3>Your board</h3><ul class="td-todo">' + (pend ? '<li><span>' + plural(pend, 'change') + ' Gmail doesn\'t have yet</span><button type="button" class="linkish" data-home="review">Review</button></li>' : '') +
      (tri.unsorted ? '<li><span>' + plural(tri.unsorted, 'card') + ' with no column</span><button type="button" class="linkish" data-home="triage">Sort them</button></li>' : '') + '</ul></section>';
    return out;
  }

  function render() {
    D = data();
    if (!D.live.some(function (r) { return r.id === open; })) { open = D.live.length ? D.live[0].id : null; menu = null; }
    $('view').innerHTML = '<div class="today' + (D.left ? '' : ' is-done') + '"><div class="td-main">' + headHtml(D) + listHtml(D) + '</div><aside class="td-aside">' + sideHtml(D) + '</aside></div>';
    popped = null;
  }
  function focusCard() { var c = document.querySelector('.td-card'); if (c) { c.focus({ preventScroll: true }); c.scrollIntoView({ block: 'nearest' }); } else if ($('td-h')) $('td-h').focus(); }
  function show(id) { open = id; menu = null; render(); focusCard(); }

  // ---------- acting: the page first, then Gmail ----------
  function find(ids) { var m = {}; ids.forEach(function (id) { m[id] = 1; }); return all().filter(function (t) { return m[t.id]; }); }
  function local(ops, spare) { var r = Y.actOn(S.snapshot, S.recent, ops, spare); S.snapshot = r.snapshot; S.recent = r.recent; ctx.rebuild(); return r.undo; }
  function redraw() { ctx.render(); }
  function setOf(ids) { var m = {}; ids.forEach(function (id) { m[id] = 1; }); return m; }
  function idsOf(ops) { return [].concat.apply([], ops.map(function (o) { return o.ids; })); }
  function pick(ops, ids) { var m = setOf(ids); return ops.map(function (o) { return { ids: o.ids.filter(function (id) { return m[id]; }), add: o.add, remove: o.remove }; }).filter(function (o) { return o.ids.length; }); }
  // 40 threads a call, one call at a time, never while a read runs: its load would bring back the mail as it was (replay puts these on top).
  // job: { ops, undo, was: the threads as you saw them, back(ids): their marks on today's list, no(n, did): what to say when Gmail refuses }
  function send(job) {
    var at = {}, ids = idsOf(job.ops); job.ids = ids; job.did = 0;
    job.was.forEach(function (t) { var m = t.msgs && t.msgs[t.msgs.length - 1]; at[t.id] = m ? m[0] : Math.floor(Date.parse(t.date) / 1000); });
    job.seen = { from: S.snapshot.historyId || '', at: at };
    for (var i = 0; i < ids.length; i += 40) queue.push({ job: job, ids: ids.slice(i, i + 40), ops: pick(job.ops, ids.slice(i, i + 40)), was: job.was });
    pump();
  }
  function pump() {
    if (sending || !queue.length || ctx.busy()) return;
    var j = queue[0]; sending = true;
    ctx.API.act(j.ops, j.job.seen).then(function (r) {
      var held = r && r.held || [], left = r && r.left || []; queue.shift(); j.job.did += j.ids.length - held.length - left.length;
      if (held.length) stays(j.job, held); if (left.length) refused(j.job, left, new Error(r.why));
    }, function (e) { queue.shift(); refused(j.job, j.ids, e); }).then(function () { sending = false; pump(); });
  }
  // Gmail didn't take it: these threads and the rest of the same click go back to how they were.
  function refused(job, ids, e) {
    queue = queue.filter(function (q) { if (q.job !== job) return true; ids = ids.concat(q.ids); return false; });
    local(pick(job.undo, ids), job.was); settle(job, ids);
    ctx.oops(e, job.no(ids.length, job.did) + ' ' + (ctx.said(e) || 'Try again.').replace(/ ?Nothing (else )?changed\./, ''), 9000);
  }
  // Somebody wrote in it after the read you were looking at: it stays, with the new message on it.
  function stays(job, recs) {
    var p = Y.patchThreads(S.snapshot, S.recent, recs, []), n = recs.length; S.snapshot = p.snapshot; S.recent = p.recent; ctx.rebuild();
    settle(job, recs.map(function (t) { return t.id; }));
    ctx.toast(job.ids.length < 2 ? 'Not archived: a new message came in on "' + subj(recs[0]) + '". It is back on your list.' : fmt(n) + ' of them got new mail since the last read, so ' + one(n, 'it stays', 'they stay') + ' in your inbox.', 9000);
  }
  function settle(job, ids) { job.back(ids); if (last && last.job === job && ids.length === job.ids.length) last = null; redraw(); }
  function replay() { queue.forEach(function (j) { local(j.ops, j.was); }); }
  // said: what the toast tells. day: { id: code } marks on today's list, taken off again by an undo or a refusal. no: as in send.
  function act(ids, add, remove, said, day, no) {
    var was = find(ids), ops = [{ ids: ids, add: add, remove: remove }], undo = local(ops), marks = day || {};
    var mark = function (on, some) { var u = ctx.ui().day; if (!u) return; Object.keys(marks).forEach(function (id) { if (some && some.indexOf(id) < 0) return; if (on) u.done[id] = marks[id]; else delete u.done[id]; }); ctx.save(); };
    var job = { ops: ops, undo: undo, was: was, back: function (x) { mark(false, x); }, no: no || function () { return 'Gmail didn\'t take that, so nothing changed.'; } };
    if (day && undo[0]) unread[ids[0]] = undo[0].add;
    mark(true); redraw(); send(job);
    offer(said, function () {
      mark(false); if (day) open = ids[0]; local(undo, was); redraw(); if (day) focusCard();
      send({ ops: undo, undo: ops, was: was, back: function (x) { mark(true, x); }, no: function (n) { return 'The undo didn\'t reach Gmail, so ' + (n > 1 ? fmt(n) + ' threads stay' : 'it stays') + (add.length ? ' in your inbox.' : ' archived.'); } });
    });
    if (last) last.job = job;
  }
  function offer(said, back, id) { last = function () { last = null; back(); ctx.toast('Undone.'); }; last.id = id; ctx.toast(said, 7000, { text: 'Undo', fn: function () { if (last) last(); } }); }
  function byId(id) { return D.rows.filter(function (r) { return r.id === id; })[0]; }
  function nextOf(id) { var l = D.live, i = l.map(function (r) { return r.id; }).indexOf(id); return l[i + 1] ? l[i + 1].id : l[i - 1] ? l[i - 1].id : null; }
  function done(id) {
    var r = byId(id), m = {}; if (!r || !r.w) return;
    if (id === open) open = nextOf(id);
    popped = id; m[id] = 'done';
    act([id], [], ['INBOX', 'UNREAD'], 'Done: archived and marked read.', m, function () { return 'Gmail didn\'t take that, so it is back on your list.'; }); focusCard();
  }
  function putOff(id, i) {
    var l = laters()[i], r = byId(id), u = ctx.ui(), t = r && r.t; if (!l || !t) return;
    if (l.until) (u.later = u.later || {})[id] = { d: t.date, u: l.until }; else (u.hidden = u.hidden || {})[id] = t.date;
    u.day.done[id] = 'later'; if (id === open) open = nextOf(id); popped = id; menu = null; ctx.save(); render(); focusCard();
    offer('Off your list ' + (l.until ? 'until ' + dayWord(Date.parse(l.until)) : 'until they write again') + '. It stays in your inbox.', function () { putBack(id); }, id);
  }
  function putBack(id) {
    var u = ctx.ui(), r = byId(id); if (!r) return;
    if (u.day.done[id] === 'done') return act([id], unread[id] || ['INBOX'], [], 'Back in your inbox.', null, function () { return 'Gmail didn\'t take that, so it stays archived.'; }), delete u.day.done[id], open = id, ctx.save(), render();
    if (u.later) delete u.later[id]; if (u.hidden) delete u.hidden[id];
    if (last && last.id === id) last = null; // nothing left for its Undo to do
    delete u.day.done[id]; open = id; ctx.save(); render(); focusCard(); ctx.toast('Back on your list.');
  }
  function sweep(i) {
    var rows = i == null ? D.sweep.rows : [D.sweep.rows[i]], ids = [].concat.apply([], rows.map(function (r) { return r.ids; }));
    act(ids, [], ['INBOX'], 'Archived ' + plural(ids.length, 'thread') + (i == null ? '' : ' from ' + rows[0].title) + '.', null, function (n, did) {
      return did ? fmt(did) + ' archived, then Gmail stopped: the other ' + fmt(n) + ' ' + one(n, 'is', 'are') + ' back in your inbox.' : 'Gmail didn\'t take that, so ' + plural(n, 'thread') + ' ' + one(n, 'is', 'are') + ' back in your inbox.';
    });
  }
  function more() { var u = ctx.ui(); u.day.ids = u.day.ids.concat(D.more.slice(0, 5).map(function (w) { return w.t.id; })); if (!open) open = D.more[0].t.id; ctx.save(); render(); focusCard(); }

  // ---------- back from Gmail: read the threads you opened again, and cross off the ones you answered ----------
  function returned() {
    var ids = Object.keys(went), tries = went; if (!ids.length || !ctx.API.check || S.reading) return;
    went = {};
    ctx.API.check(ids).then(function (r) {
      var p = Y.patchThreads(S.snapshot, S.recent, r.threads, r.gone), ok = r.threads.filter(function (t) { return I.waitsSince(t) == null; });
      S.snapshot = p.snapshot; S.recent = p.recent; replay(); ctx.rebuild();
      if (ok.length) { popped = ok[0].id; if (ok.some(function (t) { return t.id === open; })) open = nextOf(open); }
      redraw(); if (ok.length) ctx.save(); // drawing marked them answered
      if (ok.length) ctx.toast(ok.length > 1 ? fmt(ok.length) + ' answered, crossed off.' : 'Answered: ' + subj(ok[0]) + '. Crossed off.', 4000);
      // Gmail holds a sent message a few seconds (undo send): look once more
      var again = r.threads.filter(function (t) { return I.waitsSince(t) != null && tries[t.id] < 2; });
      if (again.length) { again.forEach(function (t) { went[t.id] = tries[t.id] + 1; }); setTimeout(returned, 35000); }
    }).catch(function (e) { console.error(e); }); // the next read catches up
  }

  // ---------- clicks and keys ----------
  $('view').addEventListener('click', function (e) {
    var a = e.target.closest('[data-td]'), li = e.target.closest('[data-id]'), id = a && a.dataset.id || li && li.dataset.id;
    if (!a) { if (menu) { menu = null; render(); } return; }
    var k = a.dataset.td;
    if (k === 'went') { went[id] = 1; return; } // the link opens Gmail itself
    if (k === 'open') return show(id);
    if (k === 'done') return done(id);
    if (k === 'later') { menu = menu === id ? null : id; render(); var m = document.querySelector('.td-menu button'); return m ? m.focus() : focusCard(); }
    if (k === 'until') return putOff(id, Number(a.dataset.i));
    if (k === 'back') return putBack(id);
    if (k === 'more') return more();
    if (k === 'card') return ctx.openCard(a.dataset.key);
    if (k === 'owed') { S.moreOwed = !S.moreOwed; return render(); }
    if (k === 'drop') { var u = ctx.ui(), t = find([id])[0]; (u.hidden = u.hidden || {})[id] = t.date; ctx.save(); render(); return offer('Off this list until something new comes in.', function () { delete ctx.ui().hidden[id]; ctx.save(); redraw(); }); }
    if (k === 'sweep') return sweep(Number(a.dataset.i));
    if (k === 'sweepall') return sweep(null);
  });
  // Keys while Today shows (app.js sends them here before the tabs' digits). True: taken.
  function key(e) {
    var k = e.key, inBtn = /^(BUTTON|A|SELECT|INPUT)$/.test(e.target.tagName), l = D ? D.live : [], i = l.map(function (r) { return r.id; }).indexOf(open), to;
    if (e.repeat && !/^(j|k|ArrowUp|ArrowDown)$/.test(k)) return true; // a key held down only moves, it never clears the list
    if (k === 'z' || k === 'Z') { if (!last) return false; last(); return true; }
    if (menu) {
      if (k === 'Escape') { menu = null; render(); focusCard(); return true; }
      if ('1234'.indexOf(k) >= 0) { putOff(menu, Number(k) - 1); return true; }
      if (k === 'ArrowDown' || k === 'ArrowUp') { var bs = Array.prototype.slice.call(document.querySelectorAll('.td-menu button')), n = bs.indexOf(document.activeElement); e.preventDefault(); bs[(n + (k === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus(); return true; }
    }
    if (!open) return false;
    if (k === 'j' || k === 'ArrowDown') to = l[i + 1]; else if (k === 'k' || k === 'ArrowUp') to = l[i - 1];
    else if (k === 'e') return done(open), true;
    else if (k === 'l') { menu = open; render(); document.querySelector('.td-menu button').focus(); return true; }
    else if (k === 'r' || k === 'Enter' && !inBtn) { went[open] = 1; window.open(ctx.threadUrl(open), '_blank', 'noopener'); return true; }
    else return false;
    if (to) { e.preventDefault(); show(to.id); }
    return true;
  }
  return { render: render, key: key, act: act, putOff: putOff, replay: replay, pump: pump, returned: returned, pending: function () { return queue.length; } };
};
