import {contactTime} from './drop.js';
// A quiet, repeating pentatonic phrase with a separate, scroll-controlled kitchen mix.
export function soundtrack(button) {
  let ctx, output, oil, crackle, timer;
  let playing = false;
  let progress = 0;
  let step = 0;
  let nextNote;
  let lastEffect = 0;
  const notes = [293.66, 369.99, 440, 493.88, 587.33, 659.25];
  const melody = [0,null,2,1,null,3,2,null,1,2,null,4,3,null,2,null,
    0,null,1,2,null,3,5,null,4,null,3,2,1,null,0,null];

  function note(frequency, when, volume, duration) {
    const envelope = ctx.createGain();
    const level = envelope.gain;
    level.setValueAtTime(0,when);
    level.linearRampToValueAtTime(volume,when+0.045);
    level.exponentialRampToValueAtTime(0.0001,when+duration);
    envelope.connect(output);
    for (const [ratio,strength] of [[1,1],[2.003,0.19],[3,0.045]]) {
      const string = ctx.createOscillator();
      const weight = ctx.createGain();
      string.frequency.setValueAtTime(frequency*ratio,when);
      weight.gain.value = strength;
      string.connect(weight).connect(envelope);
      string.start(when);
      string.stop(when+duration+0.01);
    }
  }

  function schedule() {
    if (!playing || ctx.state !== 'running') return;
    if (nextNote < ctx.currentTime) nextNote = ctx.currentTime+0.04;
    while (nextNote < ctx.currentTime + 0.35) {
      const pitch = melody[step % melody.length];
      if (pitch !== null) note(notes[pitch],nextNote,0.105,2.9);
      if (step % 8 === 0) {
        note(step%16 ? 110 : 146.83,nextNote,0.092,5.6);
        note(220,nextNote+0.12,0.028,4.1);
      }
      nextNote += 0.58;
      step++;
    }
  }

  function noise() {
    const length = ctx.sampleRate * 5;
    const buffer = ctx.createBuffer(1,length,ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    let pop = 0;
    for (let i = 0; i < length; i++) {
      if (Math.random() < 0.0015) pop = Math.random() * 0.56;
      pop *= 0.994;
      samples[i] = (Math.random()*2-1) * (0.32+pop);
    }
    return buffer;
  }

  function rustle(time, frequency, gain, length) {
    const source = ctx.createBufferSource();
    source.buffer = crackle;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0,time);
    env.gain.linearRampToValueAtTime(gain,time+Math.min(0.05,length*0.1));
    env.gain.exponentialRampToValueAtTime(0.0001,time+length);
    source.connect(filter).connect(env).connect(output);
    source.start(time,Math.random()*2,length);
  }

  function init() {
    ctx = new AudioContext();
    output = ctx.createGain();
    output.gain.value = 0;
    output.connect(ctx.destination);
    const echo = ctx.createDelay(1);
    echo.delayTime.value = 0.31;
    const tail = ctx.createGain();
    tail.gain.value = 0.14;
    output.connect(echo).connect(tail).connect(ctx.destination);
    crackle = noise();
    const source = ctx.createBufferSource();
    source.buffer = crackle;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 2100;
    filter.Q.value = 0.43;
    oil = ctx.createGain();
    oil.gain.value = 0;
    source.connect(filter).connect(oil).connect(output);
    source.start();
  }

  function mix(t,animated=true,liveOil=true) {
    const before = progress;
    progress = t;
    if (!playing) return;
    const now = ctx.currentTime;
    const splash = liveOil ? contactTime(innerWidth<=innerHeight) : 4.65;
    const heat = Math.min(1,Math.max(0,(t-splash)*11),Math.max(0,(6.14-t)*2.48));
    oil.gain.setTargetAtTime(heat*0.22,now,0.16);
    if (now-lastEffect < 0.4 || t < before) return;
    const contact = animated ? 3.725 : 3.86;
    for (const beat of [0.75,1.006,1.11,1.51,1.61,1.705,2.68,contact,splash,5.94,6.135,6.92]) {
      if (before >= beat || t < beat) continue;
      lastEffect = now;
      if (beat === 0.75) rustle(now,420,0.52,0.57);
      if (beat===1.006 || beat===1.11) {
        rustle(now,270,.38,.17);
        note(108,now,.063,.125);
      }
      if(beat>1.5&&beat<1.72)rustle(now,356,.22,.27);
      if (beat === 2.68) rustle(now,1700,0.32,0.95);
      if (beat === contact) {
        rustle(now,730,0.42,0.105);
        note(147,now,0.175,0.24);
        rustle(now+.043,472,.21,.067);
        note(324,now,0.042,0.16);
      }
      if (beat === splash) {
        rustle(now,490,0.32,0.49);
        rustle(now+0.056,2240,0.3,0.83);
      }
      if (beat === 5.94 || beat === 6.135) {
        note(beat===5.94 ? 740 : 880,now,0.027,0.48);
        rustle(now,860,0.13,0.103);
      }
      if (beat === 6.92) {
        for (let i=0;i<9;i++) rustle(now+0.017*i,1250+i*280,0.51-i*0.04,0.058);
      }
      break;
    }
  }

  async function toggle() {
    button.disabled = true;
    try {
      if (!ctx) init();
      await ctx.resume();
      playing = !playing;
      clearInterval(timer);
      output.gain.setTargetAtTime(playing ? 0.58 : 0,ctx.currentTime,0.08);
      if (playing) {
        nextNote = ctx.currentTime+0.04;
        mix(progress);
        schedule();
        timer = setInterval(schedule,180);
      }
      button.setAttribute('aria-pressed',String(playing));
      button.querySelector('.sound-label').textContent = playing ? 'Sound on' : 'Sound off';
    } catch {
      button.setAttribute('aria-label','Sound unavailable in this browser');
      button.querySelector('.sound-label').textContent = 'Unavailable';
    } finally {
      button.disabled = false;
    }
  }
  button.addEventListener('click',toggle);
  document.addEventListener('visibilitychange',() => {
    if (!ctx) return;
    if (document.hidden) ctx.suspend();
    else if (playing) ctx.resume();
  });
  return mix;
}
