import { Assets } from './game/Assets';
import { Game } from './game/Game';

document.addEventListener('contextmenu', (e) => e.preventDefault());

declare global {
  interface Window {
    game: Game;
  }
}

const loading = document.createElement('div');
loading.textContent = 'Đang tải...';
loading.style.cssText =
  'position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#fff;font-size:24px;background:#111;z-index:20;';
document.body.appendChild(loading);

Assets.loadAll().then(() => {
  loading.remove();
  const game = new Game(document.getElementById('game')!);
  game.start();
  window.game = game;
});
