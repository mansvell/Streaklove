import test from 'node:test';
import assert from 'node:assert/strict';
import { followKeyboard } from '../src/keyboard.js';

function setup() {
  const view = Object.assign(new EventTarget(), { height: 844, offsetTop: 0, scale: 1 });
  const win = Object.assign(new EventTarget(), {
    visualViewport: view,
    innerHeight: 844,
    innerWidth: 390,
    requestAnimationFrame: (fn) => fn(),
    cancelAnimationFrame() {},
    setTimeout,
    clearTimeout,
  });
  const field = Object.assign(new EventTarget(), { ownerDocument: {} });
  const shell = {
    style: {},
    classList: {
      toggle: (_, value) => (shell.keyboard = value),
      remove: () => (shell.keyboard = false),
    },
  };
  const stop = followKeyboard(shell, field, win);
  field.ownerDocument.activeElement = field;
  return { view, win, shell, stop };
}

test('Chat · le champ suit le décalage Safari et la fermeture du clavier', () => {
  const { view, shell, stop } = setup();
  assert.equal(shell.keyboard, false);
  view.height = 461;
  view.dispatchEvent(new Event('resize'));
  view.offsetTop = 137;
  view.dispatchEvent(new Event('scroll'));
  assert.equal(shell.keyboard, true);
  assert.deepEqual(shell.style, { height: '461px', top: '137px' });
  view.height = 844;
  view.offsetTop = 0;
  view.dispatchEvent(new Event('resize'));
  assert.equal(shell.keyboard, false);
  assert.equal(shell.style.height, '');
  stop();
  view.dispatchEvent(new Event('resize'));
  assert.equal(shell.style.height, '');
});

test('Chat · clavier redimensionnant les deux fenêtres puis rotation du téléphone', () => {
  const { view, win, shell, stop } = setup();
  win.innerHeight = view.height = 420;
  win.dispatchEvent(new Event('resize'));
  assert.equal(shell.keyboard, true);
  win.innerWidth = 844;
  win.innerHeight = view.height = 390;
  win.dispatchEvent(new Event('resize'));
  assert.equal(shell.keyboard, false);
  stop();
});

test('Chat · conserver la navigation avec le zoom et les petites variations de la barre Safari', () => {
  const { view, shell, stop } = setup();
  view.height = 791;
  view.dispatchEvent(new Event('resize'));
  assert.equal(shell.keyboard, false);
  view.scale = 2;
  view.height = 395.5;
  view.dispatchEvent(new Event('resize'));
  assert.equal(shell.keyboard, false);
  assert.equal(shell.style.height, '791px');
  stop();
});
