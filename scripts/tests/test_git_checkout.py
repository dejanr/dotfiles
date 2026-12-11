import os
from pathlib import Path
import pty
import shutil
import subprocess
import tempfile
import unittest


CHECKOUT_SCRIPT = Path(__file__).resolve().parents[1] / "git-checkout.sh"


class GitCheckoutTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        self.repo = self.root / "repo"
        self.repo.mkdir()
        self.env = {
            key: value for key, value in os.environ.items()
            if not key.startswith("GIT_")
        }
        self.env.update(GIT_CONFIG_GLOBAL=os.devnull, GIT_CONFIG_NOSYSTEM="1")
        self.git("init", "-q", "-b", "main")
        self.git("config", "user.name", "Test")
        self.git("config", "user.email", "test@example.com")
        (self.repo / "tracked.txt").write_text("original\n")
        self.git("add", ".")
        self.git("commit", "-qm", "Initial commit")
        self.git("branch", "feature/awesome-refactor")
        self.git("branch", "feature/other")
        self.git("remote", "add", "origin", str(self.root / "remote"))
        self.git("update-ref", "refs/remotes/origin/feature/awesome-refactor", "HEAD")
        self.git("update-ref", "refs/remotes/origin/feature/remote-only", "HEAD")
        self.git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/feature/remote-only")
        self.git("remote", "add", "upstream", str(self.root / "upstream"))
        self.git("update-ref", "refs/remotes/upstream/feature/upstream-only", "HEAD")

    def git(self, *args):
        return subprocess.run(
            ["git", *args], cwd=self.repo, env=self.env,
            text=True, capture_output=True, check=True,
        ).stdout.strip()

    def checkout(self, shell, *args, selection="", interactive=True):
        env = dict(self.env, FZF_RESULT=selection, TEST_ROOT=str(self.root))
        script = '''
            . "$1"
            shift
            fzf() {
              printf '%s\\n' "$@" > "$TEST_ROOT/arguments"
              command cat > "$TEST_ROOT/candidates"
              [ "$FZF_RESULT" != cancel ] || return 130
              printf '%s\\n' "$FZF_RESULT"
            }
            gco "$@"
            result=$?
            pwd > "$TEST_ROOT/cwd"
            exit "$result"
        '''
        command = [shell, "-c", script, "test", str(CHECKOUT_SCRIPT), *args]
        for name in ("arguments", "candidates", "cwd"):
            (self.root / name).unlink(missing_ok=True)
        if not interactive:
            return subprocess.run(
                command, env=env, cwd=self.repo, capture_output=True, text=True, timeout=10,
            )
        master, slave = pty.openpty()
        try:
            return subprocess.run(
                command, env=env, cwd=self.repo, stdin=slave, stdout=slave,
                stderr=subprocess.PIPE, text=True, timeout=10,
            )
        finally:
            os.close(slave)
            os.close(master)

    def test_fuzzy_checkout_and_candidates(self):
        for shell in ("bash", "zsh"):
            if not shutil.which(shell):
                continue
            with self.subTest(shell=shell):
                self.git("checkout", "-q", "main")
                result = self.checkout(shell, "awref", selection="feature/awesome-refactor")
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(self.git("branch", "--show-current"), "feature/awesome-refactor")
                self.assertIn("--query=awref", (self.root / "arguments").read_text().splitlines())
                candidates = (self.root / "candidates").read_text().splitlines()
                self.assertCountEqual(candidates, ["main", "feature/awesome-refactor", "feature/other"])

    def test_no_arguments_lists_only_local_branches(self):
        result = self.checkout("bash", selection="feature/other")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.git("branch", "--show-current"), "feature/other")
        self.assertCountEqual((self.root / "candidates").read_text().splitlines(), ["main", "feature/awesome-refactor", "feature/other"])

    def test_remote_prefix_searches_only_that_remote(self):
        result = self.checkout("bash", "origin/remonly", selection="origin/feature/remote-only")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertCountEqual((self.root / "candidates").read_text().splitlines(), ["origin/feature/awesome-refactor", "origin/feature/remote-only"])
        self.assertEqual(self.git("branch", "--show-current"), "")
        self.assertEqual(self.git("rev-parse", "HEAD"), self.git("rev-parse", "origin/feature/remote-only"))
        result = self.checkout("bash", "--track", "origin/feature/remote-only")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(self.git("rev-parse", "--abbrev-ref", "@{upstream}"), "origin/feature/remote-only")

    def test_fuzzy_checkout_enters_existing_worktree(self):
        worktree = self.root / "other checkout"
        self.git("worktree", "add", str(worktree), "feature/other")
        result = self.checkout("bash", "fo", selection="feature/other")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(Path((self.root / "cwd").read_text().strip()).resolve(), worktree.resolve())
        self.assertEqual(self.git("branch", "--show-current"), "main")

    def test_exact_names_flags_and_paths_skip_picker(self):
        for args in (("feature/awesome-refactor",), ("-b", "new-branch"), ("origin/feature/remote-only",), ("tracked.txt",)):
            with self.subTest(args=args):
                result = self.checkout("bash", *args)
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertFalse((self.root / "arguments").exists())

    def test_cancel_and_noninteractive_leave_branch_unchanged(self):
        result = self.checkout("bash", "awesome", selection="cancel")
        self.assertEqual(result.returncode, 130)
        self.assertEqual(self.git("branch", "--show-current"), "main")
        result = self.checkout("bash", "awref", interactive=False)
        self.assertNotEqual(result.returncode, 0)
        self.assertFalse((self.root / "arguments").exists())
        self.assertEqual(self.git("branch", "--show-current"), "main")


if __name__ == "__main__":
    unittest.main()
