// The home page around the message box (docs/adr/0032): to its right the kinds of work it can do, under it one section after another.
// It shows only while the chat is empty. The message box itself stays where App.jsx draws it.
import {useEffect, useRef, useState} from 'react';
import {
  ArrowTrendingUpIcon, ArrowsPointingOutIcon, BeakerIcon, BookOpenIcon, CalculatorIcon, CameraIcon, ChatBubbleLeftIcon, CheckIcon, CloudIcon, CodeBracketIcon, CubeIcon,
  CursorArrowRaysIcon, DocumentDuplicateIcon, DocumentTextIcon, EnvelopeIcon, FaceSmileIcon, FilmIcon, GlobeAltIcon, HomeIcon, LinkIcon, ListBulletIcon,
  LockClosedIcon, MagnifyingGlassIcon, MapPinIcon, MicrophoneIcon, PaintBrushIcon, PencilIcon, PencilSquareIcon, PhotoIcon, ScissorsIcon, ShareIcon, ShoppingBagIcon,
  SignalIcon, SparklesIcon, SpeakerWaveIcon, TableCellsIcon,
} from '@heroicons/react/24/outline';
import {LOGOS} from '../../../src/logos.js';
import {ICON_LIST} from '../../../src/icon-list.js';
import {ANSWER_MODES} from '../Modes.jsx';
import wolf from '../../public/flisk-wolf.svg?inline';
import {ASKS, CONNECT, FIRST, FREE_DAY, JOBS, KEPT, KINDS, NOT_YET, PAGE, PAPER, TESTED} from './data.js';
import {startStage} from './stage.js';

const ICONS = {
  globe: GlobeAltIcon, bag: ShoppingBagIcon, chart: ArrowTrendingUpIcon, cursor: CursorArrowRaysIcon, sparkles: SparklesIcon, camera: CameraIcon, calc: CalculatorIcon,
  pencil: PencilIcon, book: BookOpenIcon, check: CheckIcon, beaker: BeakerIcon, table: TableCellsIcon, home: HomeIcon, cube: CubeIcon, photo: PhotoIcon, film: FilmIcon,
  brush: PaintBrushIcon, face: FaceSmileIcon, scissors: ScissorsIcon, pdf: DocumentTextIcon, sign: PencilSquareIcon, copy: DocumentDuplicateIcon, resize: ArrowsPointingOutIcon,
  search: MagnifyingGlassIcon, map: MapPinIcon, cloud: CloudIcon, link: LinkIcon, code: CodeBracketIcon, branch: ShareIcon, list: ListBulletIcon, lock: LockClosedIcon,
  mic: MicrophoneIcon, speaker: SpeakerWaveIcon, mail: EnvelopeIcon, chat: ChatBubbleLeftIcon, wave: SignalIcon,
};
const GITHUB = 'M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2.17c-3.2.7-3.88-1.36-3.88-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.78 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.59.24 2.76.12 3.05.74.81 1.18 1.83 1.18 3.09 0 4.42-2.69 5.39-5.25 5.68.41.36.78 1.06.78 2.14v3.18c0 .31.2.67.8.56A11.5 11.5 0 0 0 12 .5Z';
const LINEAR = 'M2.2 14.6a10 10 0 0 0 7.2 7.2L2.2 14.6Zm-.2-3.4L12.8 22c.9 0 1.7-.2 2.5-.4L2.4 8.7c-.2.8-.4 1.6-.4 2.5Zm1.2-4.5 14.1 14.1c.6-.3 1.2-.7 1.8-1.1L4.3 4.9c-.4.6-.8 1.2-1.1 1.8Zm2.2-3A10 10 0 1 1 20.3 18.6L5.4 3.7Z';
const svg = (s) => 'data:image/svg+xml,' + encodeURIComponent(s);
const glyph = (d) => svg(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#17181c"><path d="${d}"/></svg>`);
const IMG = {...LOGOS, claude: LOGOS.anthropic, github: glyph(GITHUB), linear: glyph(LINEAR), platform: ICON_LIST.app ? svg(ICON_LIST.app) : wolf};

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Adds "seen" once, when the element comes into view.
function useSeen(at = 0.2) {
  const ref = useRef(null), [seen, setSeen] = useState(false);
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); o.disconnect(); } }, {threshold: at});
    o.observe(ref.current);
    return () => o.disconnect();
  }, []);
  return [ref, seen];
}
// A press that leaves the page is a link; every other press is a button.
function Go({go, onGo, className, children, ...rest}) {
  if (go.href) return <a className={className} href={go.href} {...rest}>{children}</a>;
  return <button type="button" className={className} onClick={() => onGo(go)} {...rest}>{children}</button>;
}

export function Stage({onGo}) {
  const ref = useRef(null);
  useEffect(() => startStage(ref.current, KINDS.map((k) => k.color)), []);
  return (
    <div className="h-stage" ref={ref}>
      <svg className="h-wires" aria-hidden="true" />
      <div className="h-tile" aria-hidden="true"><canvas /></div>
      <ul className="h-kinds" aria-label="What Chat can do">
        {KINDS.map((k) => (
          <li key={k.id}><Go go={k.go} onGo={onGo} className="h-kind" style={{'--c': k.color}}>
            <span className="h-led" />
            <span className="h-nm"><b>{k.name}</b><small>{k.does}</small></span>
            <span className="h-drift" aria-hidden="true"><span>{[...k.icons, ...k.icons].map((n, i) => { const I = ICONS[n]; return <i key={i}><I /></i>; })}</span></span>
          </Go></li>
        ))}
      </ul>
    </div>
  );
}

function Group({k, onGo}) {
  const [ref, seen] = useSeen();
  return (
    <div ref={ref} className={seen ? 'seen' : ''} style={{'--c': k.color}}>
      <div><h3><span className="h-led" /><span>{k.name}</span></h3><p className="h-cap">{k.does}</p></div>
      <ul>{k.items.map((x, i) => { const I = ICONS[k.icons[i]]; return (
        <li key={x.t} style={{'--i': i}}><Go go={x.go} onGo={onGo} className="h-item"><i className="h-ico"><I /></i><span><b>{x.t}</b><small>{x.p}</small></span></Go></li>
      ); })}</ul>
    </div>
  );
}

function Lab() {
  const [ref, seen] = useSeen(0.3);
  return (
    <div ref={ref} className={'h-duo' + (seen ? ' seen' : '')}>
      <div><h3>You take a photo</h3><ul className="h-card">{PAGE.map(([n, v]) => <li key={n}><span>{n}</span><span className={v === '?' ? 'q' : ''}>{v}</span></li>)}</ul></div>
      <span className="h-arrow" aria-hidden="true">→</span>
      <div className="h-glow"><h3>Chat fills in the table</h3>
        <div className="h-paper"><p className="h-formula" dir="ltr">T = 2π√(l / g)</p>
          {PAPER.map(([n, how, v], i) => <div className={'r' + (v === '—' ? ' no' : '')} key={n} style={{'--i': i}}><span>{n}<em>{how}</em></span><b>{v}</b></div>)}
        </div></div>
    </div>
  );
}

function Jobs() {
  const [ref, seen] = useSeen(0.3);
  const [job, setJob] = useState(0), [mode, setMode] = useState('fast'), [at, setAt] = useState(0);
  const j = JOBS[job], steps = [j.modes && FIRST[mode], ...j.steps].filter(Boolean), wait = j.wait ?? -1;
  // One step after another. A step that waits for the person takes longer, as it does in the chat.
  useEffect(() => {
    if (!seen) return undefined;
    if (still()) { setAt(steps.length); return undefined; }
    let n = 0, t = 0;
    setAt(0);
    const next = () => { n += 1; setAt(n); if (n < steps.length) t = setTimeout(next, n === wait ? 2200 : 950); };
    t = setTimeout(next, 950);
    return () => clearTimeout(t);
  }, [seen, job, mode]);
  return (
    <div className="h-board" ref={ref}>
      <div className="h-jobs">{JOBS.map((x, i) => <button type="button" key={x.id} aria-pressed={i === job} onClick={() => setJob(i)}><b>{x.name}</b><small>{x.hint}</small></button>)}</div>
      <div className="h-table">
        <div className="h-thead"><h3>{j.name}</h3>
          {j.modes && <div className="h-seg" role="group" aria-label="How to answer">{ANSWER_MODES.map((m) => <button type="button" key={m.id} aria-pressed={m.id === mode} onClick={() => setMode(m.id)}>{m.name}</button>)}</div>}</div>
        <ol>{steps.map((s, i) => { const st = i < at ? 'ok' : i === at && seen ? (i === wait ? 'wait' : 'try') : ''; return (
          <li key={j.id + mode + s} className={st}><span>{'0' + (i + 1)}</span><b>{s}</b><span className="h-ticks"><i /></span><span className="res">{st === 'ok' ? 'done' : st === 'wait' ? 'your turn' : st ? 'working' : 'next'}</span></li>
        ); })}</ol>
        <p className="h-note">{j.note}</p>
      </div>
    </div>
  );
}

const height = (n) => Math.log10(n) / Math.log10(400) * 100;
function Limits() {
  const [ref, seen] = useSeen(0.3);
  return (
    <div className={'h-chart' + (seen ? ' seen' : '')} ref={ref}>
      {FREE_DAY.map(([n, v, guest], i) => <div key={n} className={'h-col' + (i ? '' : ' top')} style={{'--h': height(v) + '%', '--g': height(guest) + '%', '--i': i}}><i /><i className="g" /><b>{v}</b><p>{n}<span><span>as a guest</span> {guest}</span></p></div>)}
    </div>
  );
}

const Rows = ({title, rows, good}) => <div><h3>{title}</h3><ul className="h-card">{rows.map(([a, b]) => <li key={a}><span>{a}</span><span className={good ? 'g' : ''}>{b}</span></li>)}</ul></div>;

export function Tour({onGo, onStart}) {
  // The shared Flisk footer puts itself at the end of <body>, behind the fixed app. While this page shows, it stands at its end; in <body> it is hidden (home.css).
  const foot = useRef(null);
  useEffect(() => {
    let el = null;
    const move = () => { el = document.querySelector('body > flisk-footer'); if (el) { foot.current?.append(el); watch.disconnect(); } };
    const watch = new MutationObserver(move);
    watch.observe(document.body, {childList: true});
    move();
    return () => { watch.disconnect(); if (el) document.body.append(el); };
  }, []);
  return (
    <div className="h-tour">
      <section className="alt"><div className="h-wrap"><h2><span className="px">One box</span> <em>for all of it</em></h2><div className="h-dir">{KINDS.map((k) => <Group key={k.id} k={k} onGo={onGo} />)}</div><p className="h-note">Press one and it starts in the box. A few of them ask you to sign in with GitHub.</p></div></section>

      <section><div className="h-wrap"><h2><span>A lab it solves,</span> <em>not one it makes up</em></h2><Lab />
        <div className="h-fee"><p className="big"><b dir="ltr">{TESTED.right} / {TESTED.of}</b></p><p>results were right in our own homework test</p><p className="h-note">What must be measured stays empty until you measure it. The free AI still makes mistakes, so check before you copy.</p></div></div></section>

      <section className="alt"><div className="h-wrap"><h2><span>Long jobs,</span> <em>step by step</em></h2><Jobs /><p className="h-note">Keep the tab open while it works. For work that takes days, Chat hands the task to Flisk Code on your computer.</p></div></section>

      <section><div className="h-wrap"><h2><span>Connect</span> <em>what you already use</em></h2>
        <ul className="h-apps">{CONNECT.map((c) => <li key={c.n}><Go go={c.go} onGo={onGo}><span className="thumb"><img src={IMG[c.logo]} alt="" loading="lazy" /><span>{c.tag}</span></span><b>{c.n}</b><small>{c.p}</small></Go></li>)}</ul></div></section>

      <section className="alt"><div className="h-wrap"><h2><span>Free</span> <em>every day</em></h2><Limits />
        <div className="h-strip"><div><b>$0</b><p>to start<span>no card, no sign-up</span></p></div><div><b>7</b><p>days online for a page<span>longer when you press Keep</span></p></div><div><b>12</b><p>languages<span>on the page and in the answers</span></p></div></div>
        <p className="h-note">The numbers are for one person a day, signed in. The free AI is shared by everybody, so a busy day can end early.</p></div></section>

      <section><div className="h-wrap"><h2><span>Your things</span> <em>stay yours</em></h2><div className="h-three"><Rows title="How long it is kept" rows={KEPT} /><Rows title="It asks you first" rows={ASKS} good /><Rows title="What it cannot do" rows={NOT_YET} /></div></div></section>

      <section className="end"><div className="h-wrap"><div><h2><span>What do you</span> <em>need done?</em></h2><button type="button" className="h-btn" onClick={onStart}>Write it in the box</button></div><div className="h-badge"><img src={wolf} alt="" width="118" height="118" /></div></div></section>
      <div ref={foot} className="h-foot" />
    </div>
  );
}
