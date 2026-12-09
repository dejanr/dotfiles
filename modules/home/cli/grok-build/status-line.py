import json
import os
import re
import subprocess
import sys
from pathlib import Path


def run(args, cwd=None):
    try:
        return subprocess.run(
            args, cwd=cwd, check=True, capture_output=True, text=True,
            encoding="utf-8", errors="replace", timeout=1,
        ).stdout.rstrip("\n")
    except (OSError, subprocess.SubprocessError):
        return None


def one_line(value):
    if not isinstance(value, str):
        return ""
    return " ".join("".join(c if c.isprintable() else " " for c in value).split())


def section(data, key):
    value = data.get(key)
    return value if isinstance(value, dict) else {}


def worktree_topic(cwd):
    git_dir = run(["git", "--no-optional-locks", "rev-parse", "--absolute-git-dir"], cwd)
    if not git_dir:
        return ""
    try:
        with (Path(git_dir) / "pi-session-topic").open(encoding="utf-8", errors="replace") as file:
            return one_line(file.read(4096).partition("\n")[2])
    except OSError:
        return ""


def direnv_status(cwd):
    output = run(["direnv", "status", "--json"], cwd)
    if not output:
        return ""
    try:
        data = json.loads(output)
        rc = section(section(data, "state"), "foundRC")
        if rc.get("path"):
            return "direnv ✓" if rc.get("allowed") == 0 else "direnv ✗"
    except (ValueError, AttributeError):
        pass
    return ""


def update_tmux(session_id, topic, running):
    pane = os.environ.get("TMUX_PANE", "")
    if not os.environ.get("TMUX") or not re.fullmatch(r"%\d+", pane) or not session_id:
        return

    state = run([
        "tmux", "display-message", "-pt", pane,
        "#{pane_current_command}\t#{@grok_session_id}\t#{@grok_topic}\t"
        "#{@grok_pane_running}\t#{@grok_unread}\t#{window_active}",
    ])
    if state is None:
        return
    fields = state.split("\t")
    if len(fields) != 6 or fields[0] not in ("grok", "agent-host"):
        return

    _, previous_session, previous_topic, previous_running, previous_unread, active = fields
    same_session = previous_session == session_id
    unread = previous_unread == "1" and same_session and active != "1"
    if same_session and previous_running == "1" and not running and active != "1":
        unread = True

    updates = []
    for option, previous, value in (
        ("@grok_session_id", previous_session, session_id),
        ("@grok_topic", previous_topic, topic),
        ("@grok_pane_running", previous_running, "1" if running else "0"),
        ("@grok_unread", previous_unread, "1" if unread else "0"),
    ):
        if previous == value:
            continue
        if updates:
            updates.append(";")
        # tmux parses a trailing semicolon as a command separator even in argv.
        escaped = value[:-1] + r"\;" if value.endswith(";") else value
        updates.extend(["set-option", "-pt", pane, option, escaped])

    if updates:
        run(["tmux", *updates])


def render(data):
    workspace = section(data, "workspace")
    cwd = workspace.get("current_dir") or data.get("cwd")
    local = isinstance(cwd, str) and Path(cwd).is_absolute() and Path(cwd).is_dir()
    topic = one_line(data.get("session_name"))
    if not topic and local:
        topic = worktree_topic(cwd)
    topic = topic[:120]
    running = section(data, "turn").get("started_at_ms") is not None
    update_tmux(one_line(data.get("session_id")), topic, running)

    model = one_line(section(data, "model").get("display_name"))
    context = section(data, "context_window").get("used_percentage")
    parts = [
        one_line(Path(cwd).name or cwd) if isinstance(cwd, str) else "",
        one_line(workspace.get("branch")),
        direnv_status(cwd) if local else "",
        model,
        f"{context}% ctx" if isinstance(context, int) and not isinstance(context, bool) else "",
        topic,
    ]
    return " │ ".join(part for part in parts if part)


def main():
    try:
        data = json.load(sys.stdin)
    except ValueError:
        return
    if isinstance(data, dict):
        print(render(data))


if __name__ == "__main__":
    main()
