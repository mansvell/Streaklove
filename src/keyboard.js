// Safari can pan the visual viewport as well as shrink it. A fixed element is
// positioned against the layout viewport, so follow both dimensions together.
export function followKeyboard(shell, field, win = window) {
  const view = win.visualViewport;
  let restingHeight = win.innerHeight;
  let width = win.innerWidth;
  let frame, settled;
  function fit() {
    // Let the browser pan a zoomed page normally.
    if (view && Math.abs(view.scale - 1) > 0.01) return;
    const height = view?.height || win.innerHeight;
    const focused = field === field.ownerDocument.activeElement;
    if (width !== win.innerWidth || !focused) {
      width = win.innerWidth;
      restingHeight = win.innerHeight;
    }
    const keyboard = Math.max(restingHeight, win.innerHeight) - height > 100;
    // At rest let 100dvh follow rotations, even before Safari's final resize event.
    shell.style.height = keyboard || Math.abs(win.innerHeight - height) > 1 ? height + 'px' : '';
    shell.style.top = Math.max(0, view?.offsetTop || 0) + 'px';
    shell.classList.toggle('keyboard', keyboard);
  }
  function schedule() {
    win.cancelAnimationFrame(frame);
    frame = win.requestAnimationFrame(fit);
  }
  function settle() {
    schedule();
    // Some iOS versions send the last resize before the keyboard finishes moving.
    win.clearTimeout(settled);
    settled = win.setTimeout(schedule, 380);
  }
  fit();
  view?.addEventListener('resize', schedule);
  view?.addEventListener('scroll', schedule);
  win.addEventListener('resize', settle);
  win.addEventListener('orientationchange', settle);
  win.addEventListener('pageshow', settle);
  field.addEventListener('focus', settle);
  field.addEventListener('blur', settle);
  return () => {
    win.cancelAnimationFrame(frame);
    win.clearTimeout(settled);
    view?.removeEventListener('resize', schedule);
    view?.removeEventListener('scroll', schedule);
    win.removeEventListener('resize', settle);
    win.removeEventListener('orientationchange', settle);
    win.removeEventListener('pageshow', settle);
    field.removeEventListener('focus', settle);
    field.removeEventListener('blur', settle);
    shell.classList.remove('keyboard');
    shell.style.height = '';
    shell.style.top = '';
  };
}
