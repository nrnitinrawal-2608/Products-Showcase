/* Light is the default. The choice is remembered in this browser. Runs first, so the page never flashes the wrong colour. */
(() => {
  const KEY = 'early-warning-radar-theme', root = document.documentElement;
  let mode = 'light'; try { if (localStorage.getItem(KEY) === 'dark') mode = 'dark'; } catch (e) { /* use light */ }
  const set = m => { mode = m; root.dataset.theme = m; const b = document.getElementById('theme'); if (b) { b.querySelector('b').textContent = m === 'dark' ? 'Light' : 'Dark'; b.title = m === 'dark' ? 'Change to light mode' : 'Change to dark mode'; } };
  set(mode);
  addEventListener('DOMContentLoaded', () => { set(mode); document.getElementById('theme').onclick = () => { set(mode === 'dark' ? 'light' : 'dark'); try { localStorage.setItem(KEY, mode); } catch (e) { /* works until the page is closed */ } }; });
})();
