// Code.js on a made-up mailbox: what Today's clicks and the morning note really do to Gmail. The Apps Script services are
// small stand-ins (properties, cache, lock, Utilities, the Gmail advanced service), the code is the one that ships.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const preset = createRequire(import.meta.url)('../presets/basic.json');
const ME = 'me@firm.com', HOUR = 36e5;

function app(threads, o = {}) {
  const clock = { now: Date.parse(o.now || '2026-10-14T11:20:00Z') }; // a Wednesday, 7:20 in New York
  const props = {}, cache = {}, calls = [], triggers = [], box = new Map(threads.map((t) => [t.id, structuredClone(t)]));
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [clock.now])); } static now() { return clock.now; } }
  const bytes = (x) => (typeof x === 'string' ? Buffer.from(x, 'utf8') : Buffer.from(x)), blob = (d) => ({ getBytes: () => bytes(d), getDataAsString: () => bytes(d).toString('utf8') });
  const store = (m) => ({ getProperty: (k) => (k in m ? m[k] : null), setProperty(k, v) { m[k] = String(v); }, deleteProperty(k) { delete m[k]; }, setProperties(all) { Object.assign(m, all); }, getProperties: () => ({ ...m }),
    get: (k) => (k in m ? m[k] : null), put(k, v) { m[k] = String(v); }, putAll(all) { Object.assign(m, all); }, remove(k) { delete m[k]; }, removeAll(ks) { ks.forEach((k) => delete m[k]); } });
  const call = (name, fn) => (...a) => { calls.push([name, ...a]); return fn(...a); }, missing = () => { throw new Error('Requested entity was not found.'); };
  const labelsOf = (t) => [...new Set(t.messages.flatMap((m) => m.labelIds))];
  let id = 0;
  const Gmail = { Users: {
    getProfile: call('profile', () => ({ emailAddress: ME, historyId: '900' })),
    Labels: { list: call('labels', () => ({ labels: ['INBOX', 'UNREAD', 'STARRED', 'SENT'].map((n) => ({ id: n, name: n, type: 'system' })).concat((o.labels || []).map((n) => ({ id: 'L-' + n, name: n, type: 'user' }))) })) },
    History: { list: call('history', () => ({ history: o.history || [] })) },
    Threads: {
      list: call('threads.list', (me, p) => ({ threads: [...box.values()].filter((t) => (p.labelIds ? labelsOf(t).includes('INBOX') : !labelsOf(t).includes('INBOX'))).map((t) => ({ id: t.id, historyId: t.historyId || '1' })) })),
      get: call('threads.get', (me, i) => { if (o.getFails) throw new Error('Backend Error'); return box.get(i) || missing(); }),
      modify: call('threads.modify', (body, me, i) => { if ((o.refuse || []).includes(i)) throw new Error('Labelboard: Gmail is busy. Nothing changed.'); const t = box.get(i) || missing(); t.messages.forEach((m) => { m.labelIds = [...new Set(m.labelIds.filter((l) => !body.removeLabelIds.includes(l)).concat(body.addLabelIds))]; }); return t; }),
    },
    Messages: {
      list: call('messages.list', () => ({ messages: [] })),
      insert: call('messages.insert', (m) => { if (o.insertFails) throw new Error('Mail service not enabled'); id++; box.set('note' + id, thread('note' + id, [[0, ME, 'Labelboard', '', m.labelIds]], clock.now)); box.get('note' + id).messages[0].payload.headers.find((x) => x.name === 'To').value = ME; return { id: 'mnote' + id, threadId: 'note' + id }; }),
      trash: call('messages.trash', (me, i) => { box.delete(i.replace(/^m/, '')) || missing(); }),
    },
    Settings: { Filters: { list: call('filters', () => ({ filter: [] })) } },
  } };
  const g = { console, Date: Clock, JSON, Math, Object, Array, Number, String, Gmail,
    PropertiesService: { getUserProperties: () => store(props) }, CacheService: { getUserCache: () => store(cache) },
    LockService: { getUserLock: () => ({ tryLock: () => !o.locked, waitLock() {}, releaseLock() {}, hasLock: () => true }) }, Session: { getActiveUser: () => ({ getEmail: () => 'Me@firm.com' }) },
    ScriptApp: { getProjectTriggers: () => triggers, deleteTrigger: (t) => triggers.splice(triggers.indexOf(t), 1), getService: () => ({ getUrl: () => 'https://script.example/exec' }),
      newTrigger: (fn) => ({ timeBased: () => ({ everyHours: () => ({ create: () => triggers.push({ getHandlerFunction: () => fn }) }) }) }) },
    HtmlService: { createHtmlOutputFromFile: () => ({ setTitle() { return this; }, addMetaTag() { return this; } }) },
    Utilities: { sleep(ms) { clock.now += ms; }, Charset: { UTF_8: 'utf8' }, newBlob: blob, gzip: (b) => blob(zlib.gzipSync(b.getBytes())), ungzip: (b) => blob(zlib.gunzipSync(b.getBytes())),
      base64Encode: (x) => bytes(x).toString('base64'), base64Decode: (s) => Buffer.from(s, 'base64'), base64EncodeWebSafe: (x) => bytes(x).toString('base64url'),
      formatDate: (d, tz, f) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23', weekday: 'long' }).formatToParts(d).map((x) => [x.type, x.value]));
        const dow = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].indexOf(p.weekday) + 1; return f === 'yyyy-MM-dd H u' ? `${p.year}-${p.month}-${p.day} ${Number(p.hour)} ${dow}` : `${p.weekday}, ${p.month}/${p.day}`; } } };
  vm.createContext(g);
  // the files as `npm run build` ships them, in the order Apps Script loads them
  [['Code.js', read('src/server/Code.js')], ['Rules.js', ['src/rules.js', 'src/insights.js', 'src/note.js'].map(read).join('\n')], ['Sync.js', read('src/server/Sync.js')]].forEach(([f, s]) => vm.runInContext(s, g, { filename: f }));
  const names = (n) => calls.filter((c) => c[0] === n), blobOf = (k) => JSON.parse(vm.runInContext(`JSON.stringify(getBlob_('${k}', null))`, g));
  return { g, box, calls, names, clock, props, cache, triggers, blobOf, labels: (i) => labelsOf(box.get(i)).sort() };
}
// messages: [days ago, from, subject, snippet, labels]
function thread(id, messages, now) {
  return { id, historyId: '1', messages: messages.map(([d, from, subject, snippet, labelIds], i) => ({ id: id + 'm' + i, threadId: id, historyId: '1', internalDate: String((now || Date.parse('2026-10-14T11:20:00Z')) - d * 864e5), snippet, labelIds,
    payload: { mimeType: 'text/plain', headers: [{ name: 'From', value: from }, { name: 'To', value: from === ME ? 'ana@acme.com' : ME }, { name: 'Subject', value: subject }] } })) };
}
const MAIL = () => [
  thread('t1', [[2, 'Ana <ana@acme.com>', 'Budget', 'Can you confirm the budget?', ['INBOX', 'UNREAD', 'STARRED']]]),
  thread('t2', [[3, 'Bob <bob@orbit.com>', 'Site visit', 'See you there.', ['INBOX']]]),
  thread('t3', [[6, ME, 'Quote for Northwind', 'Could you send the quote?', ['SENT']]]),
];
function readAll(a) { let c = null, r; do { r = a.g.scanInbox(c, JSON.stringify({ window: true })); c = r.next; } while (!r.done); }
const config = (o) => ({ ...preset, me: [ME], firmDomains: ['firm.com'], cards: {}, ...o });

test('Done archives in Gmail and in the stored read; the undo puts back exactly what was there; other labels are refused', () => {
  const a = app(MAIL()); readAll(a);
  assert.deepEqual([a.blobOf('snapshot').threads.map((t) => t.id), a.blobOf('recent').threads.map((t) => [t.id, !!t.ask])], [['t1', 't2'], [['t3', true]]]);
  a.g.actThreads(JSON.stringify([{ ids: ['t1'], add: [], remove: ['INBOX', 'UNREAD'] }]));
  assert.deepEqual(a.labels('t1'), ['STARRED']); // archived, read, still starred
  assert.deepEqual([a.blobOf('snapshot').threads.map((t) => t.id), a.blobOf('recent').threads.map((t) => t.id)], [['t2'], ['t1', 't3']]);
  a.g.actThreads(JSON.stringify([{ ids: ['t1'], add: ['INBOX', 'UNREAD'], remove: [] }]));
  assert.deepEqual([a.labels('t1'), a.blobOf('snapshot').threads.map((t) => t.id)], [['INBOX', 'STARRED', 'UNREAD'], ['t1', 't2']]);
  const n = a.names('threads.modify').length;
  assert.throws(() => a.g.actThreads(JSON.stringify([{ ids: ['t1'], add: ['TRASH'], remove: [] }])), /Labelboard: Today only archives/);
  assert.equal(a.names('threads.modify').length, n); // refused before Gmail heard of it
  assert.equal(JSON.parse(a.g.actThreads(JSON.stringify([{ ids: ['gone'], add: [], remove: ['INBOX'] }]))).missing, 1); // deleted meanwhile
  assert.equal(a.names('messages.insert').length + a.names('messages.trash').length, 0);
});

test('while Labelboard reads on its own a click is refused with a reason, and Gmail is not touched', () => {
  const a = app(MAIL()); readAll(a); a.cache.auto = '1';
  assert.throws(() => a.g.actThreads(JSON.stringify([{ ids: ['t1'], add: [], remove: ['INBOX'] }])), /Labelboard: .*Try again/);
  assert.equal(a.names('threads.modify').length, 0);
});

test('back from Gmail: the opened threads are read again and only those', () => {
  const a = app(MAIL()); readAll(a);
  a.box.get('t1').messages.push(...thread('t1', [[0, ME, 'Re: Budget', 'Confirmed.', ['SENT', 'INBOX']]]).messages);
  const before = a.names('threads.get').length, r = JSON.parse(a.g.checkThreads(JSON.stringify(['t1', 'gone'])));
  assert.deepEqual([r.threads.map((t) => t.id), r.gone, a.names('threads.get').length - before], [['t1'], ['gone'], 2]);
  const t = a.blobOf('snapshot').threads.find((x) => x.id === 't1'); assert.equal(t.msgs[t.msgs.length - 1][1], 1); // the last word is yours now
});

test('the morning note: once a weekday at your hour, into your own inbox, replaced the next day, never read as mail', () => {
  const a = app(MAIL()); readAll(a);
  a.g.doGet(); a.g.saveConfig(JSON.stringify(config({ auto: { note: true, hour: 7, tz: 'America/New_York' } })));
  assert.equal(a.triggers.length, 1); // the hourly run is there for it
  a.clock.now -= 2 * HOUR; a.g.runLater(); assert.equal(a.names('messages.insert').length, 0); // 5:20: too early
  a.clock.now += 2 * HOUR; a.g.runLater(); assert.equal(a.names('messages.insert').length, 1);
  const [, body, who] = a.names('messages.insert')[0], raw = Buffer.from(body.raw, 'base64url').toString('utf8');
  assert.deepEqual([who, [...body.labelIds]], ['me', ['INBOX', 'UNREAD']]);
  assert.match(raw, /^From: Labelboard <me@firm\.com>\r\nTo: me@firm\.com\r\n/); assert.doesNotMatch(raw, /^(Cc|Bcc):/m);
  const html = Buffer.from(raw.split('Content-Type: text/html')[1].split('\r\n\r\n')[1].replace(/\s/g, ''), 'base64').toString('utf8');
  assert.match(html, /2 to answer today/); assert.match(html, /Budget/); assert.match(html, /script\.example\/exec/); assert.match(html, /waiting for 1 answer/);
  a.clock.now += HOUR; a.g.runLater(); assert.equal(a.names('messages.insert').length, 1); // once a day
  readAll(a); assert.ok(!a.blobOf('snapshot').threads.some((t) => /^note/.test(t.id))); // the note isn't mail to answer
  a.clock.now += 23 * HOUR; a.g.runLater(); // Thursday
  assert.equal(a.names('messages.insert').length, 2); assert.deepEqual(a.names('messages.trash').map((c) => c[2]), ['mnote1']); assert.ok(!a.box.has('note1') && a.box.has('note2'));
  a.clock.now += 48 * HOUR; a.g.runLater(); assert.equal(a.names('messages.insert').length, 2); // Saturday
  assert.equal(a.names('threads.modify').length, 0); // it changed no mail of yours
  a.g.saveConfig(JSON.stringify(config({ auto: { note: false } }))); assert.equal(a.triggers.length, 0);
});

test('a note that fails keeps the old one and says why; one of your own reads running puts it off', () => {
  const o = {}, a = app(MAIL(), o); readAll(a); a.g.saveConfig(JSON.stringify(config({ auto: { note: true, tz: 'America/New_York' } })));
  o.insertFails = true; a.g.runLater(); assert.match(JSON.parse(a.props.note).error, /not enabled/); assert.equal(a.names('messages.trash').length, 0);
  o.insertFails = false; o.locked = true; a.g.runLater(); assert.equal(a.names('messages.insert').length, 1); // locked: not tried
  o.locked = false; a.g.runLater(); assert.equal(JSON.parse(a.props.note).error, undefined); assert.equal(JSON.parse(a.props.note).date, '2026-10-14');
  const r = JSON.parse(a.g.applyUndo('all', '[]')); assert.equal(r.done, true); // Remove everything takes the note with it
  assert.deepEqual([a.names('messages.trash').map((c) => c[2]), a.props.note], [['mnote1'], undefined]);
});

const seenOf = (a) => JSON.stringify({ from: a.blobOf('snapshot').historyId, at: Object.fromEntries(a.blobOf('snapshot').threads.map((t) => [t.id, t.msgs[t.msgs.length - 1][0]])) });
test('Done never archives a message you have not seen: the thread stays, as it is now, even when a later read already has it', () => {
  const o = {}, a = app(MAIL(), o); readAll(a); const seen = seenOf(a), ops = JSON.stringify([{ ids: ['t1', 't2'], add: [], remove: ['INBOX', 'UNREAD'] }]);
  a.box.get('t1').messages.push(...thread('t1', [[0, 'Ana <ana@acme.com>', 'Re: Budget', 'One more thing: can we move it?', ['INBOX', 'UNREAD']]]).messages);
  a.box.get('t2').messages.push(...thread('t2', [[0, ME, 'Re: Site visit', 'See you!', ['SENT']]]).messages); // your own answer doesn't hold it
  o.history = ['t1', 't2'].map((id) => ({ messagesAdded: [{ message: { threadId: id } }] }));
  readAll(a); // the read on its own, while your tab still shows the older one
  const r = JSON.parse(a.g.actThreads(ops, seen));
  assert.deepEqual([r.held.map((t) => [t.id, t.count]), r.left, a.labels('t1').includes('INBOX'), a.labels('t2')], [[['t1', 2]], [], true, ['SENT']]);
  assert.deepEqual(a.blobOf('snapshot').threads.map((t) => t.id), ['t1']);
  assert.deepEqual(JSON.parse(a.g.actThreads(JSON.stringify([{ ids: ['t1'], add: [], remove: ['INBOX'] }]), seenOf(a))).held, []); assert.ok(!a.labels('t1').includes('INBOX')); // seen now: it goes
});

test('Gmail refusing halfway: what went stays done and is said, the rest comes back; nothing done is an error', () => {
  const o = { refuse: ['t2'] }, a = app(MAIL(), o); readAll(a);
  const r = JSON.parse(a.g.actThreads(JSON.stringify([{ ids: ['t1', 't2', 't3'], add: [], remove: ['INBOX'] }])));
  assert.deepEqual([r.left, r.why], [['t2', 't3'], 'Labelboard: Gmail is busy. Nothing changed.']);
  assert.deepEqual(a.blobOf('snapshot').threads.map((t) => t.id), ['t2']); // the stored read says what Gmail does
  assert.throws(() => a.g.actThreads(JSON.stringify([{ ids: ['t2'], add: [], remove: ['INBOX'] }])), /Gmail is busy/);
});

test('an empty inbox is still read and still gets its note; an error or a tab closed mid-read costs one hour, not the day', () => {
  const o = {}, a = app(MAIL().slice(2), o); readAll(a); assert.equal(a.blobOf('snapshot').threads.length, 0);
  a.g.saveConfig(JSON.stringify(config({ auto: { note: true, read: true, tz: 'America/New_York' } }))); a.clock.now += 24 * HOUR;
  a.box.set('t9', thread('t9', [[0, 'Ana <ana@acme.com>', 'Lunch', 'Are you free?', ['INBOX']]], a.clock.now));
  o.getFails = true; a.g.runLater(); assert.equal(a.names('messages.insert').length, 0);
  o.getFails = false; a.cache.scanning = '1'; a.g.runLater(); assert.equal(a.names('messages.insert').length, 0); // a read of yours is running
  delete a.cache.scanning; a.g.runLater(); assert.equal(a.names('messages.insert').length, 1); // ten minutes later nobody is
  assert.deepEqual(a.blobOf('snapshot').threads.map((t) => t.id), ['t9']); assert.equal(a.cache.auto, undefined);
});

test('the colleague rule leaves the morning note alone', () => {
  const o = { labels: ['Team'] }, a = app([thread('c1', [[0, 'Lee <lee@firm.com>', 'Plan', 'Here it is.', ['INBOX']]])], o); readAll(a);
  a.g.saveConfig(JSON.stringify(config({ auto: { note: true, tz: 'America/New_York' } }))); a.g.runLater(); assert.ok(a.box.has('note1'));
  a.props.ownedLabels = JSON.stringify(['L-Team']);
  a.g.runPeople_([{ id: 'who:x', kind: 'people', side: 'only', title: 'Colleagues', bucket: 'team', labels: ['Team'], base: { archive: true }, extra: {}, when: null, firm: ['firm.com'], me: [ME], solo: ['Team'], others: [] }], {}, a.clock.now, a.clock.now);
  assert.deepEqual(a.names('threads.modify').map((c) => c[3]), ['c1']); assert.deepEqual(a.labels('note1'), ['INBOX', 'UNREAD']); // the colleague's thread, and only that
});
