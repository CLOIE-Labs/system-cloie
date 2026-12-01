#!/usr/bin/env bash
set -euo pipefail

install_shell_fallback() {
    touch "$HOME/.bashrc"
    if ! grep -Fqx '# System CLOIE Tailscale fallback' "$HOME/.bashrc"; then
        cat >>"$HOME/.bashrc" <<'BASHRC'

# System CLOIE Tailscale fallback
if ! pgrep -f '^([^[:space:]]*/)?tailscaled([[:space:]]+-.*)?$' >/dev/null; then
    nohup sudo -n tailscaled --tun=userspace-networking --socks5-server=localhost:1055 </dev/null >/tmp/tailscaled.log 2>&1 &
fi
BASHRC
    fi
}

copy_state() (
    temporary=$(mktemp "${2%/*}/.tailscale-state.XXXXXXXX")
    trap 'rm -f -- "$temporary"' EXIT
    install -m 0600 -- "$1" "$temporary"
    mv -fT -- "$temporary" "$2"
)

save_or_restore_state() {
    local state=/var/lib/tailscale/tailscaled.state
    # GitHub preserves /workspaces even when a full rebuild clears Docker volumes.
    local saved_dir=/workspaces/.system-cloie-tailscale
    local saved_state="$saved_dir/tailscaled.state"
    local daemon_pattern='^([^[:space:]]*/)?tailscaled([[:space:]]+-.*)?$'
    local backend

    backend=$(timeout 5s tailscale status --json --peers=false 2>/dev/null | jq -r '.BackendState') || backend=
    if [[ $backend == Running ]]; then
        install -d -m 0700 -- "$saved_dir"
        copy_state "$state" "$saved_state"
    elif [[ -s $saved_state ]]; then
        if [[ $backend == NeedsLogin || $backend == NoState ]]; then
            # Give the feature's unauthenticated daemon time to release the socket.
            pkill -TERM -f "$daemon_pattern" || true
            timeout 5s bash -c 'while pgrep -f "$1" >/dev/null; do sleep 0.1; done' bash "$daemon_pattern"
        elif pgrep -f "$daemon_pattern" >/dev/null || [[ -s $state ]]; then
            return
        fi

        install -d -m 0700 -- "${state%/*}"
        copy_state "$saved_state" "$state"
    fi
}

case "${1:-}" in
    install-shell-fallback) install_shell_fallback ;;
    save-or-restore-state) save_or_restore_state ;;
    *) exit 2 ;;
esac
