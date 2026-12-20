import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join } from 'node:path';

// git.exe by its full path: given a bare name, Windows would also run one lying in the current folder.
function gitExe() {
  const found = (process.env.PATH || '').split(delimiter).filter(isAbsolute).map((dir) => join(dir, 'git.exe')).find((file) => existsSync(file));
  if (!found) throw new Error('git.exe is not on PATH');
  return found;
}

export function shellPath(name) {
  if (process.platform !== 'win32') return name;
  const sh = execFileSync(gitExe(), ['var', 'GIT_SHELL_PATH'], { encoding: 'utf8' }).trim();
  return name === 'sh' ? sh : join(dirname(sh), name + '.exe');
}
