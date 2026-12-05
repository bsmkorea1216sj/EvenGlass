#!/usr/bin/env bash
# One-time setup on the AWS server: lets it deploy the PersonaLens Cloudflare Worker directly
# (no laptop, no browser). After this, run:  deploy-bridge
# Needs a Cloudflare API token made from the "Edit Cloudflare Workers" template.
set -e
ACC=41b039658bbbff66247940e9d7e484b0
REPO="$HOME/EvenGlass"

echo "== 1/3 wrangler + repo =="
command -v wrangler >/dev/null || sudo npm install -g wrangler
[ -d "$REPO/.git" ] || git clone -q -b feat/claude-bridge https://github.com/bsmkorea1216sj/EvenGlass.git "$REPO"

echo "== 2/3 Cloudflare token (saved to ~/.cf-token, only you can read it) =="
if [ ! -s "$HOME/.cf-token" ]; then
  read -rsp "Cloudflare API token 붙여넣기 후 Enter: " T < /dev/tty; echo
  umask 077; printf '%s' "$T" > "$HOME/.cf-token"
fi

echo "== 3/3 deploy-bridge command =="
mkdir -p "$HOME/bin"
cat > "$HOME/bin/deploy-bridge" <<EOF
#!/usr/bin/env bash
# Pull the latest bridge code from GitHub and deploy it to Cloudflare (keeps secrets and vars).
set -e
export CLOUDFLARE_API_TOKEN="\$(cat \$HOME/.cf-token)" CLOUDFLARE_ACCOUNT_ID=$ACC
cd "$REPO" && git pull -q
D="$REPO/tools/claude-bridge"
KVID=\$(wrangler kv namespace list | python3 -c "import sys,json;print(next(n['id'] for n in json.load(sys.stdin) if n['title'].endswith('even_kb')))")
cat > "\$D/wrangler.deploy.toml" <<T
name = "personalens-claude"
main = "worker.js"
compatibility_date = "2024-09-23"
account_id = "$ACC"
keep_vars = true
[[kv_namespaces]]
binding = "KB"
id = "\$KVID"
T
cd "\$D" && wrangler deploy -c wrangler.deploy.toml
EOF
chmod +x "$HOME/bin/deploy-bridge"
grep -q 'HOME/bin' "$HOME/.bashrc" || echo 'export PATH="$HOME/bin:$PATH"' >> "$HOME/.bashrc"
"$HOME/bin/deploy-bridge"
echo "완료: 이후 코드 수정 반영은 'deploy-bridge' 한 줄이면 됩니다."
