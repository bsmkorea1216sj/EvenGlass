#!/usr/bin/env bash
# Cloud Claude Code host for Even G2 (Even Terminal + Tailscale Funnel), Ubuntu 22.04/24.04.
# Run once as the default user (ubuntu) in an SSH session:
#   curl -fsSL https://raw.githubusercontent.com/bsmkorea1216sj/EvenGlass/feat/claude-bridge/tools/cloud-claude/setup-ubuntu.sh | bash
# Interactive steps (done by you): Tailscale sign-in link, Claude Code login, Funnel enable link.
set -euo pipefail
PORT=3457
USER_NAME="$(whoami)"
HOME_DIR="$HOME"

echo "== 1/6 Packages, Node.js 22 =="
sudo apt-get update -y
sudo apt-get install -y curl git ca-certificates build-essential python3
if ! command -v node >/dev/null || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
node --version

echo "== 2/6 Claude Code + Even Terminal =="
sudo npm install -g @anthropic-ai/claude-code @evenrealities/even-terminal@latest
mkdir -p "$HOME_DIR/Projects"
for n in $(seq 1 20); do mkdir -p "$HOME_DIR/Projects/$n"; done
even-terminal config claude.useSystemCli true || true

echo "== 3/6 Swap (helps on small instances) =="
if ! swapon --show | grep -q /swapfile; then
  sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile >/dev/null && sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
fi

echo "== 4/6 Tailscale (open the printed link and sign in with the same account as your phone) =="
if ! command -v tailscale >/dev/null; then curl -fsSL https://tailscale.com/install.sh | sh; fi
sudo tailscale up --hostname even-claude-cloud
tailscale ip -4

echo "== 5/6 Claude Code login (choose: Claude account with subscription; then type /exit) =="
if [ ! -s "$HOME_DIR/.claude/.credentials.json" ]; then
  (cd "$HOME_DIR/Projects" && claude /login) || true
fi

echo "== 6/6 Even Terminal service + Funnel =="
sudo tee /etc/systemd/system/even-terminal.service >/dev/null <<EOF
[Unit]
Description=Even Terminal (Claude) for Even G2
After=network-online.target tailscaled.service
Wants=network-online.target

[Service]
User=$USER_NAME
WorkingDirectory=$HOME_DIR/Projects
Environment=HOME=$HOME_DIR
ExecStart=/usr/bin/env even-terminal --provider claude --port $PORT --tailscale --cwd $HOME_DIR/Projects
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
sudo systemctl daemon-reload
sudo systemctl enable --now even-terminal
sleep 8
sudo tailscale funnel --bg http://127.0.0.1:$PORT
echo
echo "==================== DONE ===================="
echo "Tailscale address : http://$(tailscale ip -4 | head -1):$PORT"
echo "Funnel (ET_URL)   : $(sudo tailscale funnel status 2>/dev/null | grep -o 'https://[^ ]*ts.net' | head -1)"
echo "Token             : run  journalctl -u even-terminal --no-pager | grep -i 'Full token'"
echo "Logs              : journalctl -u even-terminal -f"
