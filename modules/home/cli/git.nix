{
  pkgs,
  lib,
  config,
  ...
}:

with lib;
let
  cfg = config.modules.home.cli.git;
  checkoutFunction = ''
    unalias gco 2>/dev/null || true
    gco() {
      local ref worktree
      if [ "$#" -eq 1 ] && [ "''${1#-}" = "$1" ]; then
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
  '';
  localFileCommand =
    action:
    pkgs.writeShellApplication {
      name = "git-local-${action}";
      runtimeInputs = with pkgs; [
        coreutils
        git
        gnugrep
      ];
      text = builtins.readFile ../../../scripts/git-local-common.sh + ''
        git_local_files ${action} "$@"
      '';
    };

in
{
  options.modules.home.cli.git = {
    enable = mkEnableOption "git";
  };
  config = mkIf cfg.enable {
    home.packages = [
      (localFileCommand "ignore")
      (localFileCommand "restore")
      (localFileCommand "show")
    ];

    programs.delta = {
      enable = true;
      enableGitIntegration = true;
      options = {
        dark = true;
        features = "unobtrusive-line-numbers decorations";
        side-by-side = true;
        line-numbers-left-format = "";
        line-numbers-right-format = "│ ";
      };
    };
    home.shellAliases.gb = "git branches";

    programs.zsh.initContent = mkIf config.programs.zsh.enable (
      mkAfter (
        checkoutFunction
        + ''
          if (( $+functions[compdef] )); then
            compdef _git gco=git-checkout
          fi
        ''
      )
    );
    programs.bash.bashrcExtra = mkIf config.programs.bash.enable (mkAfter checkoutFunction);

    programs.git = {
      enable = true;
      lfs.enable = true;
      settings = {
        alias.branches = ''
          !f() {
            if [ "$#" -eq 0 ]; then
              LESSUTFCHARDEF="''${LESSUTFCHARDEF:+$LESSUTFCHARDEF,}F418:p" git branch --format='%(if)%(HEAD)%(then)%(color:bold green)* %(refname:lstrip=2)%(color:reset)%(else)%(if)%(worktreepath)%(then)%(color:white) %(refname:lstrip=2)%(color:reset)%(else)  %(refname:lstrip=2)%(end)%(end)'
            else
              git branch "$@"
            fi
          }; f
        '';
        user = {
          name = "Dejan Ranisavljevic";
          email = "dejan@ranisavljevic.com";
        };
        pull = {
          rebase = true;
        };
        init = {
          defaultBranch = "main";
        };
        submodule = {
          recurse = true;
        };
        github = {
          user = "dejanr";
        };
        "url \"git@github.com:\"" = {
          insteadOf = "https://github.com/";
        };
        "filter \"lfs\"" = {
          clean = "${pkgs.git-lfs}/bin/git-lfs clean -- %f";
          smudge = "${pkgs.git-lfs}/bin/git-lfs smudge --skip -- %f";
          process = "${pkgs.git-lfs}/bin/git-lfs filter-process --skip";
          required = true;
        };
        "merge \"mergiraf\"" = {
          name = "mergiraf";
          driver = "${pkgs.mergiraf}/bin/mergiraf merge --git %O %A %B -s %S -x %X -y %Y -p %P";
        };
      };
      attributes = [
        "*.java merge=mergiraf"
        "*.rs merge=mergiraf"
        "*.go merge=mergiraf"
        "*.js merge=mergiraf"
        "*.jsx merge=mergiraf"
        "*.json merge=mergiraf"
        "*.yml merge=mergiraf"
        "*.yaml merge=mergiraf"
        "*.toml merge=mergiraf"
        "*.html merge=mergiraf"
        "*.htm merge=mergiraf"
        "*.xhtml merge=mergiraf"
        "*.xml merge=mergiraf"
        "*.c merge=mergiraf"
        "*.cc merge=mergiraf"
        "*.h merge=mergiraf"
        "*.cpp merge=mergiraf"
        "*.hpp merge=mergiraf"
        "*.cs merge=mergiraf"
        "*.dart merge=mergiraf"
        "*.scala merge=mergiraf"
        "*.sbt merge=mergiraf"
        "*.ts merge=mergiraf"
        "*.py merge=mergiraf"
      ];

      includes = [
        {
          condition = "gitdir:~/projects/futurice/";
          contents = {
            user = {
              email = "dejan.ranisavljevic@futurice.com";
              name = "Dejan Ranisavljevic";
            };
          };
        }
        {
          condition = "gitdir:~/projects/ororatech/";
          contents = {
            user = {
              email = "dejan.ranisavljevic@ororatech.com";
              name = "Dejan Ranisavljevic";
            };
          };
        }
      ];
    };
    programs.lazygit = {
      enable = true;
      settings = {
        git.pagers = [
          {
            colorArg = "always";
            pager = "delta --dark --paging=never";
          }
        ];
      };
    };
  };
}
