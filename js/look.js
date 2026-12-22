/* Light or dark. Loaded in the head, so the page opens in the visitor's last choice without a flash.
   Light is the first look. The colours of both are at the top of style.css. */
{
  const root = document.documentElement;
  const set = dark => {
    root.classList.toggle('dark', dark);
    document.querySelector('meta[name=theme-color]').content = dark ? '#0d0f12' : '#ffffff';
    document.querySelectorAll('.look-switch').forEach(b => {
      b.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
      b.title = b.getAttribute('aria-label');
    });
  };
  let dark = false;
  try { dark = localStorage.getItem('jhatpat-look') === 'dark'; } catch {}
  set(dark);
  addEventListener('DOMContentLoaded', () => {
    set(dark);
    document.querySelectorAll('.look-switch').forEach(b => b.onclick = () => {
      root.classList.add('switching');
      set(dark = !dark);
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('switching')));
      try { localStorage.setItem('jhatpat-look', dark ? 'dark' : 'light'); } catch {}
    });
  });
  // Another open tab changed it.
  addEventListener('storage', e => { if (e.key === 'jhatpat-look') set(dark = e.newValue === 'dark'); });
}
