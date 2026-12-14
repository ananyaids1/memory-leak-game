import { World3D } from './game3d/World3D.ts';
import { uiManager } from './ui/UIManager.ts';

const overlay = document.getElementById('ui-overlay');
if (overlay) {
  uiManager.mount(overlay);
}

const container = document.getElementById('game-container');
if (container) {
  new World3D(container);
}
