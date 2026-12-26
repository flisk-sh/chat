import {useEffect, useState} from 'react';
import {Button} from '@astryxdesign/core/Button';
import {BOOT} from './api.js';

// Which repository the messages are about, above the box (docs/adr/0028). Level 1 also says what chat still needs before it can work on
// a repository with a computer; at level 2 the first message says that GitHub is not connected.
export function ProjectRepo({repo, on, level, computers, onToggle, onComputer}) {
  const [github, setGithub] = useState(true);
  const signedIn = !!BOOT.login && !BOOT.anon;
  useEffect(() => {
    if (level !== 1 || !signedIn) return undefined;
    let gone = false;
    const look = () => fetch('/settings/data', {cache: 'no-store'}).then((r) => (r.ok ? r.json() : null)).then((d) => { if (!gone && d) setGithub(!!d.github); }).catch(() => {});
    void look();
    // Connecting happens in a tab of its own: look again when the person is back.
    const back = () => { if (document.visibilityState === 'visible') void look(); };
    document.addEventListener('visibilitychange', back);
    return () => { gone = true; document.removeEventListener('visibilitychange', back); };
  }, [level, signedIn]);
  return (
    <div className="project-repo">
      <span className="project-repo-name"><span>{on ? 'Working on' : 'Not working on'}</span> <code dir="ltr">{repo}</code></span>
      {!signedIn ? <Button size="sm" variant="secondary" label="Sign in with GitHub" href="/auth/start" target="_blank" />
        : level === 1 ? <>
          {!github && <Button size="sm" variant="secondary" label="Connect GitHub" href="/auth/start?again=1" target="_blank" />}
          {!computers && <Button size="sm" variant="secondary" label="Connect a computer" onClick={onComputer} />}
        </> : <Button size="sm" variant="ghost" label={on ? 'Ask something else' : 'Work on the code'} onClick={onToggle} />}
    </div>
  );
}
