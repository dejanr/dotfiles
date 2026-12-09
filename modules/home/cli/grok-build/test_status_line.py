import json
import os
import shlex
import subprocess
import sys
import tempfile
import time
import unittest
from pathlib import Path


SCRIPT = Path(__file__).with_name("status-line.py")


class StatusLineTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory(prefix="grok-status-")
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.home = self.root / "home"
        self.home.mkdir()
        self.project = self.root / "project"
        self.project.mkdir()
        self.env = {
            key: value for key, value in os.environ.items()
            if key not in ("TMUX", "TMUX_PANE") and not key.startswith("DIRENV_")
        }
        self.env.update({
            "HOME": str(self.home),
            "XDG_CONFIG_HOME": str(self.home / ".config"),
            "XDG_DATA_HOME": str(self.home / ".local/share"),
        })

    def command(self, *args, **kwargs):
        return subprocess.run(
            args, env=self.env, cwd=self.project, check=True,
            capture_output=True, text=True, timeout=5, **kwargs,
        ).stdout.rstrip("\n")

    def render(self, **data):
        return self.command(sys.executable, str(SCRIPT), input=json.dumps(data))

    def test_native_title_overrides_worktree_and_direnv_status(self):
        self.command("git", "init", "-q")
        (self.project / ".git/pi-session-topic").write_text("0" * 40 + "\nWorktree title\n")
        (self.project / ".envrc").write_text("touch envrc-ran\nexport STATUS_TEST=1\n")
        fixture = {
            "cwd": str(self.project), "workspace": {"branch": "feature"},
            "model": {"display_name": "Grok"}, "context_window": {"used_percentage": 0},
        }
        self.assertEqual(
            self.render(**fixture), "project │ feature │ direnv ✗ │ Grok │ 0% ctx │ Worktree title",
        )
        self.command("direnv", "allow")
        self.assertEqual(
            self.render(**fixture, session_name="Renamed\n\x1b title"),
            "project │ feature │ direnv ✓ │ Grok │ 0% ctx │ Renamed title",
        )
        self.assertFalse((self.project / "envrc-ran").exists())
        self.assertEqual(self.render(), "")

    def test_tmux_turn_and_session_transitions(self):
        socket = str(self.root / "tmux.sock")
        grok = self.root / "grok"
        grok.symlink_to(sys.executable)

        def tmux(*args):
            return self.command("tmux", "-S", socket, *args)

        def cleanup():
            subprocess.run(["tmux", "-S", socket, "kill-server"], capture_output=True, timeout=5)

        self.addCleanup(cleanup)
        tmux("-f", "/dev/null", "new-session", "-d", "-s", "test", "-n", "grok",
             f"exec {shlex.quote(str(grok))} -c 'import time; time.sleep(60)'")
        panel = tmux("list-panes", "-t", "test:grok", "-F", "#{pane_id}")
        for _ in range(30):
            if tmux("display-message", "-pt", panel, "#{pane_current_command}") == "grok":
                break
            time.sleep(0.05)
        else:
            self.skipTest("tmux does not report the test executable's symlink name")

        tmux("new-window", "-t", "test", "-n", "other", "sleep 60")
        self.env["TMUX"] = tmux("display-message", "-pt", panel, "#{socket_path},#{pid},0")
        self.env["TMUX_PANE"] = panel

        def state():
            return tmux("display-message", "-pt", panel,
                        "#{@grok_session_id}|#{@grok_topic}|#{@grok_pane_running}|#{@grok_unread}")

        self.render(session_id="one", session_name="Topic;", turn={"started_at_ms": 1})
        self.assertEqual(state(), "one|Topic;|1|0")
        self.render(session_id="one", session_name="Topic;")
        self.assertEqual(state(), "one|Topic;|0|1")
        self.render(session_id="two", session_name="Next topic")
        self.assertEqual(state(), "two|Next topic|0|0")
        self.render(session_id="two", session_name="Next topic", turn={"started_at_ms": 2})
        tmux("select-window", "-t", "test:grok")
        self.render(session_id="two", session_name="Next topic")
        self.assertEqual(state(), "two|Next topic|0|0")
        self.render(session_id="two")
        self.assertEqual(state(), "two||0|0")
        other = tmux("list-panes", "-t", "test:other", "-F", "#{pane_id}")
        self.env["TMUX_PANE"] = other
        self.render(session_id="wrong", session_name="Not a Grok pane", turn={"started_at_ms": 3})
        self.assertEqual(tmux("display-message", "-pt", other, "#{@grok_session_id}"), "")


if __name__ == "__main__":
    unittest.main()
