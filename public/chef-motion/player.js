/* Also usable from a plain Canvas page without Vite. All coordinates are logical pixels. */
window.ChefMotion = (() => {
  const base = new URL('.', document.currentScript.src);
  const sheets = new Map();
  let spec;
  const ready = Promise.all([
    fetch(new URL('clips.json', base)).then(response => {
      if (!response.ok) throw Error('Missing chef clip metadata');
      return response.json();
    }).then(value => { spec = value; }),
    ...['ti','na'].map(async key => {
      const image = new Image();
      image.src = new URL(`${key}.png`, base);
      await image.decode();
      sheets.set(key, image);
    }),
  ]).then(() => true, () => false);

  function draw(ctx, key, pose, elapsed, x, y, {mirror=false, scale=1, held=null} = {}) {
    const sheet = sheets.get(key), clip = spec?.clips[pose];
    if (!sheet || !clip) return false;
    const time = Math.max(0, elapsed);
    const tick = Math.floor(time * clip.frames / clip.seconds);
    const frame = clip.loop ? tick % clip.frames : Math.min(clip.frames-1, tick);
    const [w,h] = spec.size;
    const sw = w * spec.scale, sh = h * spec.scale;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(mirror ? -scale : scale, scale);
    ctx.drawImage(sheet, frame*sw, clip.row*sh, sw, sh, -spec.feet[0], -spec.feet[1], w, h);
    if (held) {
      const phase = 2*Math.PI*frame/clip.frames;
      const bob = pose === 'carry' ? -2.3*Math.abs(Math.sin(phase)) : -.85*Math.sin(phase);
      ctx.translate(spec.hands[0]-spec.feet[0], spec.hands[1]-spec.feet[1]+bob);
      if (mirror) ctx.scale(-1,1);
      held(ctx);
    }
    ctx.restore();
    return true;
  }
  return {ready, draw, duration: pose => spec?.clips[pose]?.seconds ?? 0};
})();
