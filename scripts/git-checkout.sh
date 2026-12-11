unalias gco 2>/dev/null || true

_gco_branches() {
  local query="${1-}" remote="" name
  git rev-parse --git-dir >/dev/null || return
  while IFS= read -r name; do
    case "$query" in
      "$name"/*) remote="$name" ;;
    esac
  done < <(git remote)
  if [ -n "$remote" ]; then
    git for-each-ref --sort=-committerdate \
      --format='%(if)%(symref)%(then)%(else)%(refname:lstrip=2)%(end)' "refs/remotes/$remote/" | awk 'NF'
  else
    git for-each-ref --sort=-committerdate --format='%(refname:lstrip=2)' refs/heads
  fi
}

_gco_pick_branch() {
  local query="$1" branches="$2"
  shift 2
  [ -n "$branches" ] || return 1
  printf '%s\n' "$branches" | fzf --query="$query" --prompt='branch> ' --no-multi --select-1 \
    --style=minimal --layout=reverse --height='~40%' --min-height=0 \
    --border=none --info=inline-right --no-scrollbar "$@"
}

gco() {
  local ref worktree branches selected
  if [ -t 0 ] && [ -t 1 ] && {
    [ "$#" -eq 0 ] || {
      [ "$#" -eq 1 ] && [ "${1#-}" = "$1" ] &&
        ! git rev-parse --verify --quiet "$1" >/dev/null 2>&1 &&
        ! git ls-files --error-unmatch -- "$1" >/dev/null 2>&1
    }
  }; then
    branches=$(_gco_branches "${1-}") || return
    selected=$(_gco_pick_branch "${1-}" "$branches") || return
    set -- "$selected"
  fi

  if [ "$#" -eq 1 ] && [ "${1#-}" = "$1" ]; then
    ref="refs/heads/$1"
    if git show-ref --verify --quiet "$ref" 2>/dev/null &&
       [ "$(git symbolic-ref --quiet HEAD)" != "$ref" ]; then
      worktree=$(git for-each-ref --format='%(worktreepath)' "$ref") || return
      if [ -n "$worktree" ]; then
        builtin cd -- "$worktree"
        return
      fi
    fi
  fi
  git checkout "$@"
}
