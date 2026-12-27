import './app.css';
import './home/home.css';
import '@astryxdesign/core/reset.css';
import '@astryxdesign/core/astryx.css';
import {useState, useLayoutEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {Theme} from '@astryxdesign/core/theme';
import {themes, defaultThemeSlug} from '../astryx-themes.js';
import App from './App.jsx';
// The 3D Earth (src/earth.js) wakes when the page says data-theme=earth and class home. Light and dark keep the data-theme that
// Astryx reads: tooltips and other inverted surfaces take their colours from it, not from the look of the phone or computer.
const sync = (v) => {
  const r = document.documentElement;
  r.dataset.scheme = v;
  if (v === 'system') delete r.dataset.theme; else r.dataset.theme = v;
  r.classList.toggle('home', v === 'earth');
  // The browser's own bar takes the colour of the page (#603).
  const bg = getComputedStyle(document.body).backgroundColor;
  if (!/^rgba\(.*, 0\)$/.test(bg)) document.querySelector('meta[name=theme-color]')?.setAttribute('content', bg);
};
function Root() {
  const [scheme, setScheme] = useState(() => { try { return localStorage.getItem('chat_scheme') || ((window.__BOOT__ || {}).theme === 'earth' ? 'earth' : 'system'); } catch (e) { return 'system'; } });
  const set = (v) => { setScheme(v); try { localStorage.setItem('chat_scheme', v); } catch (e) { /* storage blocked */ } };
  // Runs after the layout effect of Theme, which writes data-theme too.
  useLayoutEffect(() => sync(scheme), [scheme]);
  return <Theme theme={themes[defaultThemeSlug]} mode={scheme === 'earth' ? 'dark' : scheme}><App scheme={scheme} setScheme={set} /></Theme>;
}
createRoot(document.getElementById('root')).render(<Root />);
