#!/bin/bash
# PreToolUse guard for Bash: deny pushes to main, force-push, reset --hard; ask before public posts.
# An agent pull request (head branch claude/*) is opened without asking: the gel merge job checks it.
# Each command segment (split on ; && || | and newlines) is checked on its own.
input=$(cat)
cmd=$(jq -r '.tool_input.command // ""' <<<"$input")
dir=$(jq -r '.cwd // ""' <<<"$input")
out() { jq -n --arg d "$1" --arg r "$2" '{hookSpecificOutput:{hookEventName:"PreToolUse",permissionDecision:$d,permissionDecisionReason:$r}}'; exit 0; }
while IFS= read -r seg; do
  seg="${seg#"${seg%%[![:space:]]*}"}"
  if grep -Eq '^([^ =]+=[^ ]+ )*git( -C [^ ]+)? push( |$)' <<<"$seg"; then
    grep -Eq -- '( --force| --force-with-lease| -f( |$)| \+[^ ]+)' <<<"$seg" && out deny "Force-push is blocked by the safety hook."
    grep -Eq -- '( |:)(main|master)( |$)' <<<"$seg" && out deny "Pushing to main is blocked by the safety hook. Push a branch and open a PR."
  fi
  grep -Eq '^([^ =]+=[^ ]+ )*git( -C [^ ]+)? reset .*--hard' <<<"$seg" && out deny "git reset --hard is blocked by the safety hook."
  if grep -Eq '^([^ =]+=[^ ]+ )*gh pr create( |$)' <<<"$seg"; then
    head=$(grep -Eo -- '--head[ =][^ ]+' <<<"$seg" | head -1 | sed -E 's/^--head[ =]//; s/^[^:]+://')
    if [ -z "$head" ]; then
      repo=$(grep -Eo -- '(-R|--repo)[ =][^ ]+' <<<"$seg" | head -1)
      [ -z "$repo" ] && head=$(git -C "${dir:-.}" branch --show-current 2>/dev/null)
    fi
    [[ "$head" == claude/* ]] && continue
  fi
  grep -Eq '^([^ =]+=[^ ]+ )*(gh (issue|pr) (create|comment|review)|gh (release|gist) create|(npm|bun) publish)' <<<"$seg" && out ask "Public post: confirm before it goes out."
done < <(sed -E 's/(&&|\|\||;|\|)/\n/g' <<<"$cmd")
exit 0
