// Soundboard + UI sounds, synthesised with WebAudio (no audio files to ship).
const Sfx = (() => {
  let ac, master;
  const ctx = () => {
    if (!ac) { ac = new AudioContext(); master = ac.createGain(); master.connect(ac.destination); }
    if (ac.state === 'suspended') ac.resume();
    master.gain.value = (+localStorage.sbVol || 60) / 100;
    return ac;
  };
  const osc = (type, f, t0, t1, g = .3, dest) => {
    const o = ac.createOscillator(), v = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t0);
    v.gain.setValueAtTime(0, t0); v.gain.linearRampToValueAtTime(g, t0 + .01);
    v.gain.setValueAtTime(g, Math.max(t0 + .01, t1 - .05)); v.gain.linearRampToValueAtTime(0, t1);
    o.connect(v); v.connect(dest || master); o.start(t0); o.stop(t1 + .02); return o;
  };
  const noise = (t0, dur, g, hp = 1000) => {
    const b = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain();
    s.buffer = b; f.type = 'highpass'; f.frequency.value = hp; v.gain.value = g;
    s.connect(f); f.connect(v); v.connect(master); s.start(t0);
  };
  const lp = (freq) => { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq; f.connect(master); return f; };

  const board = {
    airhorn: ['Airhorn', '📯', t => { const f = lp(2600);
      [[0, .14], [.18, .32], [.36, 1.1]].forEach(([a, b]) => { osc('sawtooth', 466, t + a, t + b, .22, f); osc('sawtooth', 587, t + a, t + b, .18, f); osc('sawtooth', 698, t + a, t + b, .12, f); }); }],
    ding: ['Ding', '🔔', t => { [[1318, .35], [2637, .12], [3951, .05]].forEach(([f, g]) => {
      const o = ac.createOscillator(), v = ac.createGain(); o.frequency.value = f; v.gain.setValueAtTime(g, t); v.gain.exponentialRampToValueAtTime(.0001, t + 1.6);
      o.connect(v); v.connect(master); o.start(t); o.stop(t + 1.7); }); }],
    tada: ['Ta-da', '🎉', t => { [523, 659, 784].forEach((f, i) => osc('triangle', f, t + i * .09, t + i * .09 + .12, .25));
      [523, 659, 784, 1046].forEach(f => osc('triangle', f, t + .3, t + 1.3, .14)); }],
    boing: ['Boing', '🌀', t => { const o = osc('sine', 120, t, t + .7, .4);
      o.frequency.exponentialRampToValueAtTime(620, t + .12); o.frequency.exponentialRampToValueAtTime(180, t + .7);
      const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 18; lg.gain.value = 40; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + .7); }],
    rimshot: ['Ba-dum-tss', '🥁', t => { [0, .2].forEach(a => { const o = osc('sine', 160, t + a, t + a + .25, .7); o.frequency.exponentialRampToValueAtTime(45, t + a + .25); });
      noise(t + .1, .08, .5, 2000); noise(t + .42, .9, .45, 6000); }],
    wow: ['Wow', '😮', t => { const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 6; f.connect(master);
      f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(1800, t + .45); f.frequency.exponentialRampToValueAtTime(400, t + 1);
      const o = osc('sawtooth', 200, t, t + 1, .9, f); o.frequency.linearRampToValueAtTime(240, t + .5); o.frequency.linearRampToValueAtTime(190, t + 1); }],
    buzzer: ['Wrong', '❌', t => { osc('square', 98, t, t + .75, .18, lp(900)); osc('square', 104, t, t + .75, .12, lp(900)); }],
    trombone: ['Sad Trombone', '🎺', t => { const f = lp(1400);
      [392, 370, 349].forEach((n, i) => osc('sawtooth', n, t + i * .38, t + i * .38 + .34, .2, f));
      const o = osc('sawtooth', 330, t + 1.14, t + 2.2, .2, f); const l = ac.createOscillator(), lg = ac.createGain();
      l.frequency.value = 6; lg.gain.value = 9; l.connect(lg); lg.connect(o.frequency); l.start(t + 1.3); l.stop(t + 2.2); }],
  };
  // Soft "glass bell" voice: sine + gentle overtones, fast attack, long smooth tail, light echo.
  let space;
  const room = () => {
    if (space) return space;
    const d = ac.createDelay(), fb = ac.createGain(), wet = ac.createGain(), f = ac.createBiquadFilter();
    d.delayTime.value = .13; fb.gain.value = .28; wet.gain.value = .22; f.type = 'lowpass'; f.frequency.value = 2400;
    d.connect(f); f.connect(fb); fb.connect(d); f.connect(wet); wet.connect(master);
    return space = d;
  };
  const bell = (f, t, g = .12, dur = .9) => {
    const out = ac.createGain(); out.connect(master); out.connect(room());
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(g, t + .008);
    out.gain.exponentialRampToValueAtTime(.0001, t + dur);
    [[1, 1], [2, .28], [3.01, .08]].forEach(([m, a]) => {
      const o = ac.createOscillator(), v = ac.createGain(); o.frequency.value = f * m; v.gain.value = a;
      if (m > 1) { v.gain.setValueAtTime(a, t); v.gain.exponentialRampToValueAtTime(.0001, t + dur * .45); }
      o.connect(v); v.connect(out); o.start(t); o.stop(t + dur + .05);
    });
  };
  const ui = {
    join: t => { bell(659, t, .11, .7); bell(988, t + .1, .11, 1.1); },              // E5 -> B5, rising
    leave: t => { bell(988, t, .1, .6); bell(659, t + .1, .1, .9); },                // B5 -> E5, falling
    peer_join: t => { bell(880, t, .07, .5); bell(1319, t + .07, .06, .8); },
    peer_leave: t => { bell(1047, t, .06, .5); bell(784, t + .07, .06, .7); },
    mute: t => { bell(523, t, .07, .25); },
    unmute: t => { bell(784, t, .07, .25); },
    ring: t => { [[784, 0], [988, .12], [1175, .24], [988, .5], [1175, .62], [1568, .74]].forEach(([f, d]) => bell(f, t + d, .09, .9)); },
    ping: t => { bell(1319, t, .08, .5); bell(1760, t + .08, .07, .9); },
  };
  return {
    board,
    play(id) { const c = ctx(), t = c.currentTime + .01; (board[id]?.[2] || ui[id])?.(t); },
  };
})();
