const movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export function bindControls({ spawn, pick, act, dash }) {
  const stick = document.querySelector('#stick');
  const knob = document.querySelector('#knob');
  const keys = new Set();
  const thumb = { x: 0, z: 0 };
  let pointer = null;
  let originX = 0;
  let originY = 0;

  function reset() {
    pointer = null;
    thumb.x = 0;
    thumb.z = 0;
    knob.style.transform = '';
  }

  stick.addEventListener('pointerdown', event => {
    if (pointer !== null || event.button !== 0) return;
    pointer = event.pointerId;
    originX = event.clientX;
    originY = event.clientY;
    stick.setPointerCapture(pointer);
  });
  stick.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer) return;
    const x = event.clientX - originX;
    const z = event.clientY - originY;
    const radius = Math.max(24, stick.clientWidth * .42);
    const divisor = Math.max(radius, Math.hypot(x, z));
    thumb.x = x / divisor;
    thumb.z = z / divisor;
    knob.style.transform = `translate(${thumb.x * radius * .73}px, ${thumb.z * radius * .73}px)`;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stick.addEventListener(type, event => {
      if (event.pointerId === pointer) reset();
    });
  }

  const actionKeys = { Space: pick, KeyE: act, ShiftLeft: dash, ShiftRight: dash };
  window.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey || (event.code === 'Space' && event.target.id === 'start')) return;
    if (event.code in actionKeys) {
      event.preventDefault();
      if (!event.repeat) actionKeys[event.code]();
    } else if (movementKeys.has(event.code)) {
      event.preventDefault();
      keys.add(event.code);
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => {
    keys.clear();
    reset();
  });

  document.querySelector('#pick').addEventListener('click', pick);
  document.querySelector('#act').addEventListener('click', act);
  document.querySelector('#dash').addEventListener('click', dash);
  for (const button of document.querySelectorAll('[data-spawn]')) {
    button.addEventListener('click', () => spawn(button.dataset.spawn));
  }

  return () => {
    const x = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft'));
    const z = Number(keys.has('KeyS') || keys.has('ArrowDown')) - Number(keys.has('KeyW') || keys.has('ArrowUp'));
    return x || z ? { x, z } : thumb;
  };
}
