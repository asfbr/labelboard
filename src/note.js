/* Labelboard's morning note: the day's list as one message in your own inbox (Settings → Runs on its own, off by default).
   Pure: compose() writes it from the same numbers as Today (insights.js), due() says whether it is time, mime() packs it. The
   server puts it in the inbox (Code.js runNote_); the board shows it before you switch it on. */
var LabelboardNote = (function (R, I) {
  'use strict';
  var DAY = 864e5, SIZE = 7;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var fmt = function (n) { return String(n).replace(/\B(?=(\d{3})+$)/g, ','); };
  var plural = function (n, one, many) { return fmt(n) + ' ' + (n === 1 ? one : many || one + 's'); };

  // local: { date: 'YYYY-MM-DD', hour, dow (1 Monday … 7) } where you are. From the hour you picked, weekdays, once a day; a run
  // that came late still counts until six hours after.
  function due(local, auto, last) {
    var at = hourOf(auto);
    return !!(auto && auto.note) && local.dow <= 5 && local.hour >= at && local.hour < at + 6 && last !== local.date;
  }
  function hourOf(auto) { var n = auto && auto.hour; return n >= 0 && n <= 17 ? Number(n) : 7; }

  function name(t) { return t.fromName || t.from; }
  function ago(n) { return n < 1 ? 'today' : n < 2 ? 'since yesterday' : n + ' days'; }
  var WHY = { back: 'you put it off until now', star: 'starred', again: 'wrote again', asks: 'asks you something' };
  function threadUrl(me, t) { return 'https://mail.google.com/mail/u/?authuser=' + encodeURIComponent(me) + '#' + (t.labels.indexOf('INBOX') >= 0 ? 'inbox' : 'all') + '/' + t.id; }

  // d: { snapshot, recent, config, seeds, now, dateText, url (the board, '' while unknown) } → { subject, text, html }
  function compose(d) {
    var c = d.config, u = c.ui || {}, me = d.snapshot.account, mail = R.mailOf(d.snapshot, d.recent), built = R.buildCards(mail, c, d.seeds || []);
    var pr = I.priorities(d.snapshot, built, c, d.now, { hidden: u.hidden, later: u.later, colleaguesOut: u.colleaguesOut }), list = pr.waiting.slice(0, Number(u.daySize) || SIZE);
    var news = I.news(mail, built, c, d.now - DAY), owed = I.owed(d.snapshot.threads.concat(d.recent ? d.recent.threads : []), c, d.now, u.hidden), auto = I.sweep(d.snapshot, built, c, d.now).n;
    var cols = R.bucketById(c), color = function (id) { var b = cols[id], k = b && b.color && b.color.backgroundColor; return /^#[0-9a-f]{6}$/i.test(k || '') ? k : '#bdb8cc'; };
    var names = list.map(function (w) { return name(w.t); }).filter(function (n, i, a) { return a.indexOf(n) === i; });
    var subject = list.length ? fmt(list.length) + ' to answer today: ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ' and others' : '') : 'Nothing waits on you today';
    var came = news.n ? plural(news.n, 'thread') + ' came in since yesterday' + (news.n - news.stay ? ', ' + fmt(news.n - news.stay) + ' already out of your inbox' : '') + '.' : 'No new mail since yesterday.';
    var why = function (w) { return w.why.map(function (k) { return WHY[k]; }).filter(Boolean).slice(0, 2).concat(w.days < 1 ? 'came in today' : 'waiting ' + ago(w.days)).join(', '); };
    var T = 'font-family:Arial,Helvetica,sans-serif;', muted = 'color:#5d5970;font-size:13px;';
    var link = function (url, text, style) { return '<a href="' + esc(url) + '" style="' + (style || 'color:#6247d6') + '">' + esc(text) + '</a>'; };
    var rows = list.map(function (w) {
      return '<tr><td width="6" style="background:' + color(w.bucket) + ';border-radius:3px 0 0 3px">&nbsp;</td><td style="padding:10px 14px;background:#ffffff;' + T + 'font-size:15px;color:#1d2230"><b>' + esc(name(w.t)) + '</b><br>' +
        link(threadUrl(me, w.t), w.t.subject || '(no subject)', 'color:#1d2230;font-size:16px') + '<br><span style="' + muted + '">' + esc(why(w)) + '</span></td></tr><tr><td colspan="2" height="6"></td></tr>';
    }).join('');
    var tail = [];
    if (owed.length) tail.push('You\'re waiting for ' + plural(owed.length, 'answer') + ': ' + owed.slice(0, 3).map(function (o) { return (o.name || o.who) + ' (' + o.days + ' days)'; }).join(', ') + (owed.length > 3 ? ' and others' : '') + '.');
    if (auto > 2) tail.push(fmt(auto) + ' automated threads sit in your inbox; Today archives them in one click.');
    if (pr.waiting.length > list.length) tail.push(plural(pr.waiting.length - list.length, 'older thread') + ' can wait.');
    var html = '<div style="background:#ecebf1;padding:24px 16px"><table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:620px;margin:0 auto;border-collapse:separate"><tr><td colspan="2" style="' + T + 'color:#1d2230;padding-bottom:16px">' +
      '<div style="' + muted + '">' + esc(d.dateText) + '</div><div style="font-size:30px;font-weight:bold;letter-spacing:-.02em;line-height:1.2">' + esc(list.length ? fmt(list.length) + ' to answer today' : 'Nothing waits on you') + '</div><div style="' + muted + 'padding-top:4px">' + esc(came) + '</div></td></tr>' + rows +
      '<tr><td colspan="2" style="' + T + 'font-size:14px;line-height:1.6;color:#1d2230;padding:10px 0 16px">' + tail.map(esc).join('<br>') + '</td></tr>' +
      (d.url ? '<tr><td colspan="2">' + link(d.url, 'Open Today', T + 'display:inline-block;background:#6247d6;color:#ffffff;font-weight:bold;font-size:15px;text-decoration:none;padding:11px 22px;border-radius:999px') + '</td></tr>' : '') +
      '<tr><td colspan="2" style="' + T + 'font-size:12px;color:#5d5970;padding-top:18px">Labelboard put this note in your inbox. It was never sent: only you have it. Tomorrow\'s replaces it. Switch it off in Settings, Runs on its own.</td></tr></table></div>';
    var text = [d.dateText, list.length ? fmt(list.length) + ' to answer today' : 'Nothing waits on you', came, ''].concat(list.map(function (w, i) { return (i + 1) + '. ' + name(w.t) + ': ' + (w.t.subject || '(no subject)') + ' (' + why(w) + ')\n   ' + threadUrl(me, w.t); }))
      .concat([''], tail, d.url ? ['', 'Open Today: ' + d.url] : []).join('\n');
    return { subject: subject, text: text, html: html };
  }
  // The message as Gmail's messages.insert takes it: from you to you, text and HTML. b64: UTF-8 base64 (Utilities on the server, Buffer in tests).
  function mime(note, me, now, b64) {
    var wrap = function (s) { return b64(s).replace(/(.{76})/g, '$1\r\n'); }, B = 'labelboard-note', part = function (type, body) { return '--' + B + '\r\nContent-Type: ' + type + '; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n' + wrap(body) + '\r\n'; };
    // an encoded word holds 75 characters at most: 11 characters of a subject are safe in one, whatever the script
    var words = Array.from(note.subject), subject = []; while (words.length) subject.push('=?UTF-8?B?' + b64(words.splice(0, 11).join('')) + '?=');
    return ['From: Labelboard <' + me + '>', 'To: ' + me, 'Subject: ' + subject.join('\r\n '), 'Date: ' + new Date(now).toUTCString().replace('GMT', '+0000'), 'X-Labelboard: note', 'MIME-Version: 1.0', 'Content-Type: multipart/alternative; boundary="' + B + '"', '', ''].join('\r\n') +
      part('text/plain', note.text) + part('text/html', note.html) + '--' + B + '--\r\n';
  }
  return { due: due, hourOf: hourOf, compose: compose, mime: mime };
})(typeof LabelboardRules !== 'undefined' ? LabelboardRules : require('./rules.js'), typeof LabelboardInsights !== 'undefined' ? LabelboardInsights : require('./insights.js'));
if (typeof module !== 'undefined') module.exports = LabelboardNote;
