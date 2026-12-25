import { describe, expect, it } from 'vitest';
import { Luna } from '@uaudio/luna-builder-sdk';
globalThis.Luna = Luna;
await import('../logic.js');
const L = globalThis.AddOnLogic;

describe('Plugin Browser', () => {
  it('lists, inserts and remembers categories', async () => {
    const engine = new Luna.MockEngine();
    engine.addSession('abc', { name: 'Demo', tracks: ['Vocal'] });
    engine.addPlugin('x.comp', { name: 'Comp', manufacturer: 'UA', categories: ['Dynamics'], effectType: 'effect' });
    await engine.settled();
    const luna = await Luna.connect({ port_: engine.port() });
    const session = await luna.session();
    const track = session.tracks.items[0];
    const list = await L.list(luna, session);
    expect(list.map((p) => p.name)).toContain('Comp');
    expect(L.channels(session).map((c) => c.id)).toContain(track.id);
    expect(L.accepts(track, { instrument: true })).toBe(false);
    await L.select(session, [track.id]);
    expect(L.picked(session).map((c) => c.id)).toEqual([track.id]);
    const slot = await L.insert(track, list.find((p) => p.name === 'Comp'));
    expect(slot.pluginId.value).toBe('x.comp');
    await L.save(luna, 'cats', L.toggle({}, 'Вокал', 'x.comp'));
    const state = await L.loadState(luna);
    expect(state.cats).toEqual({ 'Вокал': ['x.comp'] });
    expect(L.menu(list, { ...state, favs: ['x.comp'] })[0][1][0][1]).toHaveLength(1);
    expect(L.menu(list, state)[1][1][0][1].map((p) => p.name)).toEqual(['Comp']);
  });
  it('takes the format from the id when LUNA reports none', async () => {
    const engine = new Luna.MockEngine();
    engine.addSession('abc', { name: 'Demo', tracks: ['Vocal'] });
    engine.addPlugin('com.acme.vst3.comp', { name: 'Comp', effectType: 'effect', sdkType: '' });
    await engine.settled();
    const luna = await Luna.connect({ port_: engine.port() });
    const session = await luna.session();
    const list = await L.list(luna, session);
    expect(list.find((p) => p.name === 'Comp').format).toBe('VST3');
    expect(L.visible(list, ['VST']).map((p) => p.name)).not.toContain('Comp');
  });
  it('removes a LUNA favorite in the browser', () => {
    const p = { pluginId: 'a', favorite: true };
    expect(L.isFav(p, { favs: [], unfavs: [] })).toBe(true);
    expect(L.isFav(p, { favs: [], unfavs: ['a'] })).toBe(false);
  });
  it('searches names before manufacturers', () => {
    const p = [{ name: 'EQ', manufacturer: 'Pro Audio' }, { name: 'Pro-Q 4', manufacturer: 'FabFilter' }];
    expect(L.search(p, 'pro').map((x) => x.name)).toEqual(['Pro-Q 4']);
    expect(L.search(p, 'pro q4').map((x) => x.name)).toEqual(['Pro-Q 4']);
    expect(L.search(p, 'fabf').map((x) => x.name)).toEqual(['Pro-Q 4']);
  });
  it('sees an instrument already on the track', async () => {
    const slot = (id) => ({ effects: { load: async () => {}, byId: () => ({ pluginId: { value: id } }) } });
    expect(await L.instrumentOn(slot('x.synth'))).toBe('x.synth');
    expect(await L.instrumentOn(slot(''))).toBeNull();
  });
  it('leaves cue buses out of the track list', () => {
    const bus = (t) => ({ id: t, busType: { value: t } });
    const s = { visibleTracks: [], buses: { items: [bus('master'), bus('aux'), bus('cue_0'), bus('cue_3')] } };
    expect(L.channels(s).map((c) => c.id)).toEqual(['master', 'aux']);
  });
  it('carries categories over from the test builds', async () => {
    const data = { [L.OLD_CTX]: { cats: { Old: ['a'] } }, [L.CTX]: {} };
    const luna = { storage: { context: (c) => ({ get: async (k) => data[c][k] }) } };
    expect((await L.loadState(luna)).cats).toEqual({ Old: ['a'] });
  });
  it('reorders categories and filters formats', () => {
    expect(L.move(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']);
    expect(L.move(['a', 'b', 'c'], 'a', null)).toEqual(['b', 'c', 'a']);
    const p = [{ format: 'VST3' }, { format: 'AU' }, { format: 'UADx' }];
    expect(L.visible(p, ['VST']).map((x) => x.format)).toEqual(['AU', 'UADx']);
  });
});
