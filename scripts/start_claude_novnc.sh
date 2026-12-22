#!/usr/bin/env bash
set -e

pkill -f "Xvfb :99" 2>/dev/null || true
pkill -f "x11vnc.*:99" 2>/dev/null || true
pkill -f "websockify.*6080" 2>/dev/null || true
pkill -f "loginClaude.js" 2>/dev/null || true
rm -f /root/marketing-mij/data/claude_browser_session/Singleton* 2>/dev/null || true

nohup Xvfb :99 -screen 0 1280x860x24 -ac -nolisten unix -listen tcp >/tmp/xvfb_claude.log 2>&1 &
sleep 1

x11vnc -display 127.0.0.1:99 -noshm -nopw -listen 127.0.0.1 -forever -shared -rfbport 5900 -bg -o /tmp/x11vnc_claude.log
nohup websockify --web=/usr/share/novnc/ 127.0.0.1:6080 127.0.0.1:5900 >/tmp/novnc_claude.log 2>&1 &
sleep 1

nohup env DISPLAY=127.0.0.1:99 node /root/marketing-mij/src/claude_video/loginClaude.js >/tmp/login_claude_novnc.log 2>&1 &
sleep 3

echo "=== VNC & Chromium Status ==="
ss -tlnp | grep -E '5900|6080' || true
ps aux | grep claude_browser_session | grep -v grep | head -n 2 || true
