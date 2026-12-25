const AddOnLogic = {
  CTX: 'com.nestormusic.plugin_browser',
  OLD_CTX: 'com.example.plugin_browser', // test builds saved here

  async loadState(luna) {
    const s = luna.storage.context(AddOnLogic.CTX);
    const old = luna.storage.context(AddOnLogic.OLD_CTX);
    const get = async (k, d) => (await s.get(k)) ?? (await old.get(k)) ?? d;
    const cats = await get('cats', {});
    return { cats, order: AddOnLogic.order(cats, await get('order', [])), recent: await get('recent', []),
      closed: await get('closed', []), favs: await get('favs', []), unfavs: await get('unfavs', []), hidden: await get('hidden', []) };
  },
  save(luna, key, value) {
    return luna.storage.context(AddOnLogic.CTX).set(key, value);
  },

  // All effects and instruments: any of them can be dragged to any suitable track.
  async list(luna, session) {
    const ask = (insertType) => luna.plugins.query({ insertType, sessionUid: session.uid });
    const fx = await ask('effect_0');
    const inst = await ask('instrument');
    await luna.plugins.load();
    const withFormat = (p) => ({ ...p, format: AddOnLogic.format(luna.plugins.byId(p.pluginId)?.sdkType.value || Luna.pluginFormat(p.pluginId)) });
    return [...inst.map((p) => ({ ...p, instrument: true })), ...fx].map(withFormat);
  },

  // The channels selected in LUNA, else the focused one.
  picked(session) {
    const ids = session.context.selectionTracks.value ?? [];
    const list = AddOnLogic.channels(session).filter((c) => ids.includes(c.id));
    const focused = session.focusedChannel.value;
    return list.length ? list : focused ? [focused] : [];
  },
  async select(session, ids) {
    await session.context.selectionTracks.set(ids);
    await session.context.lastSelectedTrack.set(ids.at(-1) ?? null);
  },

  // Our own list first; LUNA's favorites count unless removed here.
  isFav(p, state) {
    return state.favs.includes(p.pluginId) || (p.favorite && !(state.unfavs ?? []).includes(p.pluginId));
  },

  accepts(channel, plugin) {
    return !plugin.instrument || channel.trackType?.value === 'instrument';
  },
  channels(session) {
    // Monitoring buses (cue, headphone, talkback…) are not places to mix plugins into.
    const monitoring = /^(cue_|headphone|talkback|loopback|input)/;
    return [...session.visibleTracks, ...session.buses.items.filter((b) => !monitoring.test(b.busType?.value ?? ''))];
  },

  // Saved order first, then any category the order does not know yet.
  order(cats, order) {
    const known = order.filter((n) => Object.hasOwn(cats, n));
    return [...known, ...Object.keys(cats).filter((n) => !known.includes(n))];
  },
  move(order, name, before) {
    const rest = order.filter((n) => n !== name);
    const at = before === null ? rest.length : rest.indexOf(before);
    rest.splice(at, 0, name);
    return rest;
  },

  format(sdk) {
    return { vst: 'VST', vst3: 'VST3', au: 'AU', aax: 'AAX', uad2: 'UAD', uadx: 'UADx' }[sdk] ?? '';
  },
  // The VST and AU buttons; other formats (UAD) always show.
  visible(plugins, hidden) {
    return plugins.filter((p) => !hidden.includes(p.format.startsWith('VST') ? 'VST' : p.format));
  },

  // Left column: [section title, [[label, plugins]]]
  menu(plugins, state) {
    const by = (keys) => {
      const m = new Map();
      for (const p of plugins) for (const k of keys(p)) m.set(k, [...(m.get(k) ?? []), p]);
      return [...m].sort((a, b) => a[0].localeCompare(b[0]));
    };
    const pick = (ids) => ids.map((id) => plugins.find((p) => p.pluginId === id)).filter(Boolean);
    return [
      ['Quick access', [['Favorites', plugins.filter((p) => AddOnLogic.isFav(p, state))], ['Recent', pick(state.recent)]]],
      ['Categories', state.order.map((n) => [n, pick(state.cats[n])])],
      ['Manufacturers', by((p) => [p.manufacturer || 'Unknown'])],
    ];
  },

  // Names first: "pro q4" finds "Pro-Q 4". Manufacturers only when no name matches.
  search(plugins, text) {
    const flat = (t) => (t ?? '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    const q = flat(text);
    if (!q) return plugins;
    const words = text.toLowerCase().split(/\s+/).map(flat).filter(Boolean);
    const rank = (name) => {
      if (flat(name).startsWith(q)) return 0;
      const parts = name.toLowerCase().split(/[^\p{L}\p{N}]+/u);
      if (words.every((w) => parts.some((p) => p.startsWith(w)))) return 1;
      return flat(name).includes(q) ? 2 : 3;
    };
    const hits = plugins.map((p) => [rank(p.name), p]).filter(([r]) => r < 3)
      .sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name)).map(([, p]) => p);
    return hits.length ? hits : plugins.filter((p) => flat(p.manufacturer).startsWith(q));
  },

  toggle(cats, name, id) {
    const ids = cats[name] ?? [];
    return { ...cats, [name]: ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id] };
  },

  // The id of the instrument already on the channel, or nothing.
  async instrumentOn(channel) {
    await channel.effects.load();
    return channel.effects.byId('instrument')?.pluginId.value || null;
  },

  async insert(channel, plugin) {
    if (plugin.instrument) {
      await channel.effects.load();
      const slot = channel.effects.byId('instrument');
      await slot.setPlugin(plugin.pluginId);
      return slot;
    }
    return channel.insert(plugin.pluginId);
  },
};
globalThis.AddOnLogic = AddOnLogic;
