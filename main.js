const $ = (id) => document.getElementById(id);
let luna, session, channel, state, plugins = [], selected = 'Quick access/Favorites', run = 0, releases = [], dragged = false;
// Messages hold the bottom line for a few seconds, then hover hints take over again.
let holdUntil = 0, hovered = null;
const showHint = () => { if (Date.now() >= holdUntil) $('status').textContent = hintFor(hovered); };
const say = (t) => { $('status').textContent = t; holdUntil = Date.now() + 4000; setTimeout(showHint, 4050); };
const KEY = /Mac/.test(navigator.platform) ? 'Cmd' : 'Ctrl';
const HINTS = [
  ['#search', 'Type to search. Enter inserts the first match, Esc clears'],
  ['.fmt', 'Show or hide plugins of this format'],
  ['.add', 'Create a new category'],
  ['.fold', 'Show or hide this section'],
  ['#list button[data-id]', `Drag to a track, category or Favorites. ${KEY}-click selects several. Right-click for more`],
  ['[data-fav]', 'Your favorites. Drag plugins here to add them'],
  ['#side [data-cat]', 'Drag plugins here. Drag the category to reorder, right-click to rename or delete'],
  ['#side button', 'Click to show these plugins'],
  ['#tracks [data-ch]', `Click to select. ${KEY}-click selects several tracks`],
];
const hintFor = (el) => HINTS.find(([css]) => el?.closest(css))?.[1] ?? '';
const fail = (e) => say(`Failed: ${e.message}`);

function button(label, note, onclick, onmenu) {
  const b = document.createElement('button');
  const s = document.createElement('span'), n = document.createElement('small');
  s.textContent = label; n.textContent = note;
  b.append(s, n);
  b.onclick = onclick;
  if (onmenu) b.oncontextmenu = (e) => { e.preventDefault(); onmenu(e); };
  return b;
}

const put = (key, value) => { state[key] = value; AddOnLogic.save(luna, key, value).catch(fail); render(); };
const marked = new Set(); // plugins selected in the list
function setFav(ids, on) {
  const without = (list) => list.filter((x) => !ids.includes(x));
  put('favs', on ? [...without(state.favs), ...ids] : without(state.favs));
  put('unfavs', on ? without(state.unfavs) : [...without(state.unfavs), ...ids]);
}
const flip = (list, v) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
const usable = () => AddOnLogic.visible(plugins, state.hidden);

// Pointer events, not HTML drag and drop: they behave the same in every web view.
function drag(row, targets, onDrop, label) {
  row.onpointerdown = (e) => {
    if (e.button !== 0) return;
    let over = null, ghost = null, scrolled = 0;
    dragged = false;
    const clear = () => document.querySelectorAll('.drop').forEach((n) => n.classList.remove('drop'));
    const move = (ev) => {
      if (!dragged && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 5) return;
      if (label && !dragged) { // make room: only drop targets stay on the left
        scrolled = $('side').scrollTop;
        $('side').classList.add('dragging');
        $('side').scrollTop = 0;
      }
      if (label && !dragged) markTracks(row.items());
      dragged = true;
      // Scroll the left column when the pointer is near its top or bottom (many categories).
      const r = $('side').getBoundingClientRect();
      if (label && ev.clientX < r.right) $('side').scrollTop += ev.clientY < r.top + 24 ? -12 : ev.clientY > r.bottom - 24 ? 12 : 0;
      if (label && !ghost) { ghost = document.createElement('div'); ghost.id = 'ghost'; ghost.textContent = typeof label === 'function' ? label() : label; document.body.append(ghost); }
      if (ghost) { ghost.style.left = `${ev.clientX + 12}px`; ghost.style.top = `${ev.clientY + 8}px`; }
      clear();
      over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(targets);
      if (over?.classList.contains('off')) over = null;
      over?.classList.add('drop');
    };
    const end = (ev) => {
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', end);
      removeEventListener('pointercancel', end);
      clear(); ghost?.remove(); markTracks(null);
      if (label && dragged) { $('side').classList.remove('dragging'); $('side').scrollTop = scrolled; }
      if (ev.type === 'pointerup' && dragged && over) onDrop(over);
    };
    
    addEventListener('pointermove', move);
    addEventListener('pointerup', end);
    addEventListener('pointercancel', end);
  };
}

function markTracks(items) {
  for (const b of document.querySelectorAll('#tracks [data-ch]')) {
    const c = AddOnLogic.channels(session).find((x) => x.id === b.dataset.ch);
    b.classList.toggle('off', !!items && !!c && !items.some((p) => AddOnLogic.accepts(c, p)));
  }
}

function renderTracks() {
  const box = $('tracks');
  const open = !state.closed.includes('Tracks');
  box.classList.toggle('shut', !open);
  const head = button('Tracks', '', () => { put('closed', flip(state.closed, 'Tracks')); renderTracks(); });
  head.className = open ? 'fold open' : 'fold';
  box.replaceChildren(head, ...(session ? AddOnLogic.channels(session) : []).map((c) => {
    const b = button(c.name.value ?? c.id, '', (e) => {
      const ids = AddOnLogic.picked(session).map((x) => x.id);
      const next = e.metaKey || e.ctrlKey ? flip(ids, c.id) : [c.id];
      AddOnLogic.select(session, next).catch(fail);
    });
    b.dataset.ch = c.id;
    b.classList.toggle('on', session.context.selectionTracks.value?.includes(c.id) || (!session.context.selectionTracks.value?.length && c.id === channel?.id));
    return b;
  }));
}

function draggable(row, name) {
  row.classList.add('cat');
  row.dataset.cat = name;
  drag(row, '[data-cat], [data-end]', (over) => {
    if (over.dataset.cat !== name) put('order', AddOnLogic.move(state.order, name, over.dataset.cat ?? null));
  });
}

function render() {
  const all = usable();
  const side = $('side');
  side.replaceChildren();
  let shown = [];
  for (const [title, groups] of AddOnLogic.menu(all, state)) {
    const open = !state.closed.includes(title);
    const head = document.createElement('div');
    head.className = 'head';
    const toggle = button(title, '', () => put('closed', flip(state.closed, title)));
    toggle.className = open ? 'fold open' : 'fold';
    head.append(toggle);
    if (title === 'Categories') {
      const add = button('+', '', (e) => { e.stopPropagation(); askName(e, '', addCategory); });
      add.className = 'add'; add.textContent = '+'; add.title = 'New category';
      head.append(add);
    }
    if (title === 'Manufacturers') head.classList.add('mf');
    side.append(head);
    for (const [name, items] of groups) {
      const key = `${title}/${name}`;
      if (key === selected) shown = items;
      if (!open) continue;
      const mine = title === 'Categories';
      const b = button(name, items.length, () => {
        if (mine && dragged) return (dragged = false);
        selected = key; $('search').value = ''; render();
      }, mine ? (e) => categoryMenu(e, name) : null);
      b.classList.toggle('on', key === selected);
      if (mine) draggable(b, name);
      if (title === 'Manufacturers') b.classList.add('mf');
      if (name === 'Favorites') b.dataset.fav = '1';
      side.append(b);
    }
    if (title === 'Categories' && open) {
      const end = document.createElement('div'); // drop here to move to the bottom
      end.dataset.end = '1'; end.className = 'cat'; end.style.height = '8px';
      side.append(end);
    }
  }
  const q = $('search').value;
  if (q.trim()) shown = AddOnLogic.search(all, q);
  // Selection only ever covers what is on screen.
  for (const id of marked) if (!shown.some((p) => p.pluginId === id)) marked.delete(id);
  const chosen = (p) => (marked.has(p.pluginId) ? shown.filter((x) => marked.has(x.pluginId)) : [p]);
  const paint = () => [...$('list').children].forEach((n) => n.classList.toggle('on', marked.has(n.dataset.id)));
  $('list').replaceChildren(...shown.map((p) => {
    const b = button(p.name, p.format, (e) => {
      if (dragged) return (dragged = false);
      const had = marked.has(p.pluginId);
      if (!(e.metaKey || e.ctrlKey)) marked.clear();
      if (had && (e.metaKey || e.ctrlKey)) marked.delete(p.pluginId); else marked.add(p.pluginId);
      paint();
    }, (e) => {
      if (!marked.has(p.pluginId)) { marked.clear(); marked.add(p.pluginId); paint(); }
      pluginMenu(e, chosen(p));
    });
    b.dataset.id = p.pluginId;
    b.items = () => chosen(p);
    drag(b, '#tracks [data-ch], #side [data-cat], #side [data-fav]', (over) => {
      const items = chosen(p), ids = items.map((x) => x.pluginId);
      if (over.dataset.fav) return setFav(ids, true);
      if (over.dataset.cat) return setCats({ ...state.cats, [over.dataset.cat]: [...new Set([...state.cats[over.dataset.cat], ...ids])] });
      const sel = AddOnLogic.picked(session);
      insert(items, sel.some((c) => c.id === over.dataset.ch) ? sel : AddOnLogic.channels(session).filter((c) => c.id === over.dataset.ch));
    }, () => (chosen(p).length > 1 ? `${chosen(p).length} plugins` : p.name));
    return b;
  }));
  paint();
  if (!shown.length && q.trim()) $('list').replaceChildren(button('Nothing found', '', null));
  document.querySelectorAll('.fmt').forEach((b) => b.classList.toggle('on', !state.hidden.includes(b.dataset.f)));
}

function popup(e, nodes) {
  const pop = $('pop');
  pop.replaceChildren(...nodes);
  pop.style.display = 'block';
  pop.style.left = `${Math.min(e.clientX, innerWidth - pop.offsetWidth - 8)}px`;
  pop.style.top = `${Math.min(e.clientY, innerHeight - pop.offsetHeight - 8)}px`;
}
const close = () => ($('pop').style.display = 'none');

function askName(e, value, done) {
  const i = document.createElement('input');
  i.value = value; i.placeholder = 'Name, then Enter';
  i.onkeydown = (ev) => { if (ev.key === 'Enter' && i.value.trim()) { close(); done(i.value.trim()); } };
  popup(e, [i]);
  i.focus();
}
function setCats(cats, order = state.order) {
  state.order = AddOnLogic.order(cats, order);
  AddOnLogic.save(luna, 'order', state.order).catch(fail);
  put('cats', cats);
}
function addCategory(name) {
  setCats({ ...state.cats, [name]: state.cats[name] ?? [] });
}
function pluginMenu(e, items) {
  e.preventDefault();
  e.stopPropagation();
  const ids = items.map((p) => p.pluginId);
  const all = (n) => ids.every((id) => state.cats[n].includes(id));
  const line = () => document.createElement('hr');
  const item = (n) => button(n, all(n) ? '✓' : '', () => {
    close();
    const rest = state.cats[n].filter((id) => !ids.includes(id));
    setCats({ ...state.cats, [n]: all(n) ? rest : [...rest, ...ids] });
  });
  const inIt = state.order.filter(all);
  const fav = items.every((p) => AddOnLogic.isFav(p, state));
  popup(e, [
    button('Add to selected track', '', () => { close(); insert(items); }),
    button(fav ? 'Remove from favorites' : 'Add to favorites', '', () => { close(); setFav(ids, !fav); }),
    line(),
    ...(inIt.length ? [...inIt.map(item), line()] : []),
    ...state.order.filter((n) => !inIt.includes(n)).map(item),
    ...(state.order.length > inIt.length ? [line()] : []),
    button('New category…', '', (ev) => { ev.stopPropagation(); askName(e, '', (n) => setCats({ ...state.cats, [n]: [...new Set([...(state.cats[n] ?? []), ...ids])] })); }),
  ]);
}
function categoryMenu(e, name) {
  popup(e, [
    button('Rename', '', (ev) => { ev.stopPropagation(); askName(e, name, (n) => {
      if (n === name || state.cats[n]) return;
      selected = `Categories/${n}`;
      setCats(Object.fromEntries(Object.entries(state.cats).map(([k, v]) => [k === name ? n : k, v])), state.order.map((x) => (x === name ? n : x)));
    }); }),
    button('Delete category', '', () => { close(); const c = { ...state.cats }; delete c[name]; setCats(c); }),
  ]);
}

// Our own dialog: a LUNA web view does not show confirm().
function confirmReplace(text) {
  return new Promise((resolve) => {
    const veil = document.createElement('div');
    veil.id = 'veil';
    const box = document.createElement('div'), p = document.createElement('p');
    p.textContent = text;
    const done = (answer) => { veil.remove(); removeEventListener('keydown', esc); resolve(answer); };
    const esc = (e) => { if (e.key === 'Escape') done(false); };
    box.append(p, button('Cancel', '', () => done(false)), button('Replace', '', () => done(true)));
    veil.append(box);
    document.body.append(veil);
    addEventListener('keydown', esc);
  });
}

async function insert(items, targets = session ? AddOnLogic.picked(session) : []) {
  if (!targets.length) return say('Select a track or drag the plugin onto one');
  if (items.some((p) => p.instrument)) {
    const taken = [];
    try {
      for (const c of targets) {
        if (!items.some((p) => p.instrument && AddOnLogic.accepts(c, p))) continue;
        const id = await AddOnLogic.instrumentOn(c);
        if (id) taken.push(`${c.name.value} (${plugins.find((p) => p.pluginId === id)?.name ?? id})`);
      }
    } catch (e) { return fail(e); }
    if (taken.length && !(await confirmReplace(`Replace the instrument on ${taken.join(', ')}? Its settings will be lost.`))) return say('Cancelled');
  }
  say('Inserting…');
  const added = new Set(), missed = [];
  let count = 0;
  for (const c of targets) {
    let instrument = false; // a track holds one instrument, so only the first one goes on
    for (const p of items) {
      const skip = () => missed.push(`${p.name} → ${c.name.value}`);
      if (!AddOnLogic.accepts(c, p) || (p.instrument && instrument)) { skip(); continue; }
      try {
        if (await AddOnLogic.insert(c, p)) { count++; added.add(p.pluginId); instrument ||= !!p.instrument; }
        else skip();
      } catch (e) { skip(); }
    }
  }
  say([count && `Added: ${count}`, missed.length && `Not added: ${missed.join(', ')}`].filter(Boolean).join('. '));
  if (!added.size) return;
  state.recent = [...added, ...state.recent.filter((id) => !added.has(id))].slice(0, 10);
  await AddOnLogic.save(luna, 'recent', state.recent);
  render();
}

function retarget() {
  channel = session?.focusedChannel.value;
  const sel = session ? AddOnLogic.picked(session) : [];
  $('target').textContent = sel.length > 1 ? `${sel.length} tracks` : sel[0]?.name.value ?? 'No track';
  renderTracks();
}

async function refresh() {
  const mine = ++run;
  try {
    const found = session ? await AddOnLogic.list(luna, session) : [];
    if (mine !== run) return;
    plugins = found;
    if (!session) say('Open a session in LUNA');
    else showHint();
  } catch (e) { plugins = []; fail(e); }
  render();
}

let binding = 0, bound;
async function bindSession() {
  const next = luna.sessions.current();
  if (bound !== undefined && next?.uid === bound) return; // same session: nothing to redo
  bound = next?.uid ?? null;
  const mine = ++binding;
  releases.forEach((u) => u());
  releases = [];
  session = next;
  if (session) {
    await session.ready();
    if (mine !== binding) return; // a newer session took over while loading
    const names = new Set();
    const watch = () => {
      for (const c of AddOnLogic.channels(session)) {
        if (!names.has(c.id)) { names.add(c.id); releases.push(c.name.onChange(retarget)); if (c.busType) releases.push(c.busType.onChange(retarget)); }
      }
      retarget();
    };
    releases.push(session.context.selectionTracks.onChange(retarget), session.focusedChannel.onChange(retarget), session.tracks.onChange(watch), session.buses.onChange(watch));
    watch();
  }
  retarget();
  await refresh();
}

async function start() {
  for (;;) {
    try { luna = await Luna.connect(); break; }
    catch (e) { say('Waiting for LUNA…'); await new Promise((r) => setTimeout(r, 1500)); }
  }
  Luna.bindShortcuts(luna);
  state = await AddOnLogic.loadState(luna);
  await luna.sessions.ready();
  luna.sessions.focused.onChange(bindSession);
  luna.sessions.onChange(bindSession);
  $('search').oninput = render;
  $('search').onkeydown = (e) => {
    const first = AddOnLogic.search(usable(), e.target.value)[0];
    if (e.key === 'Enter' && e.target.value.trim() && first) insert([first]);
  };
  document.querySelectorAll('.fmt').forEach((b) => (b.onclick = () => put('hidden', flip(state.hidden, b.dataset.f))));
  // No system menu (Look Up, Translate…) anywhere except in text fields.
  document.addEventListener('contextmenu', (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); });
  // Buttons never keep keyboard focus, so Space and other LUNA keys cannot trigger them.
  document.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); });
  document.addEventListener('mouseover', (e) => { hovered = e.target; showHint(); });
  document.addEventListener('click', (e) => { if (!$('pop').contains(e.target)) close(); });
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return;
    close();
    // Leave the search field, so the keys go back to LUNA.
    if (document.activeElement === $('search')) { $('search').value = ''; $('search').blur(); render(); } });
  await bindSession();
}
start().catch(fail);
