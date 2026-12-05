# Deploying Echora

This guide puts an Echora server on the internet for free, using an Oracle Cloud "Always Free" VM.
Pick the region closest to your users. For Israel that's **Israel Central (Jerusalem)**, a few
milliseconds from anywhere in the country.

## 1. Create the VM

1. Sign up at <https://cloud.oracle.com> and choose **Israel Central (Jerusalem)** as your *home region*
   (Always Free resources only exist in the home region, and it can't be changed later).
2. **Compute → Instances → Create instance**
   - Image: **Ubuntu 24.04**
   - Shape: **VM.Standard.A1.Flex** (Ampere ARM), 2 OCPU / 12 GB is plenty
   - Add your SSH key
3. In the instance's **Virtual Cloud Network → Security List**, add ingress rules:
   - TCP 80, 443 (website + app)
   - UDP 3478 and UDP 49160-49200 (TURN, optional, see step 5)
4. On the VM, open the same ports in the OS firewall:
   ```bash
   sudo iptables -I INPUT -p tcp -m multiport --dports 80,443 -j ACCEPT
   sudo iptables -I INPUT -p udp --dport 3478 -j ACCEPT
   sudo iptables -I INPUT -p udp --dport 49160:49200 -j ACCEPT
   sudo netfilter-persistent save
   ```

## 2. Build and run the server

```bash
curl --proto '=https' -sSf https://sh.rustup.rs | sh -s -- -y && source ~/.cargo/env
sudo apt install -y build-essential git
git clone https://github.com/Adamgsvs/echora && cd echora/server
cargo build --release
```

Create `/etc/systemd/system/echora.service`:

```ini
[Unit]
Description=Echora server
After=network.target

[Service]
User=ubuntu
WorkingDirectory=/home/ubuntu/echora/server
Environment=PORT=7300
Environment=ECHORA_DB=/home/ubuntu/echora-data/echora.db
Environment=ECHORA_UPLOADS=/home/ubuntu/echora-data/uploads
# Environment=GIPHY_KEY=your-key
ExecStart=/home/ubuntu/echora/server/target/release/echora-server
Restart=always

[Install]
WantedBy=multi-user.target
```

```bash
mkdir -p ~/echora-data
sudo systemctl enable --now echora
```

## 3. HTTPS (required for microphones)

Browsers only allow microphone and camera access on HTTPS pages. Point a domain (or a free
subdomain from a service like DuckDNS) at the VM's public IP, then install Caddy:

```bash
sudo apt install -y caddy
echo 'chat.example.com {
  reverse_proxy localhost:7300
}' | sudo tee /etc/caddy/Caddyfile
sudo systemctl reload caddy
```

Caddy gets and renews a Let's Encrypt certificate on its own. WebSockets work through it with no
extra settings.

## 4. Point the apps at it

- Web: open `https://chat.example.com/app/`
- Desktop: **Settings → Advanced → Server address** → `https://chat.example.com`

To ship a desktop build that uses your server by default, change `DEFAULT_SERVER` at the top of
`client/app.js` before running `npm run build` in `desktop/`.

## 5. (Optional) TURN for strict networks

Calls are peer to peer. Most home and mobile networks are fine with STUN only, but some (strict
corporate Wi-Fi, some carriers) need a TURN relay:

```bash
sudo apt install -y coturn
sudo tee /etc/turnserver.conf <<'EOF'
listening-port=3478
min-port=49160
max-port=49200
fingerprint
lt-cred-mech
user=echora:CHANGE_THIS_PASSWORD
realm=chat.example.com
EOF
sudo systemctl enable --now coturn
```

Then add it to `RTC_CFG` in `client/app.js`:

```js
{ urls: 'turn:chat.example.com:3478', username: 'echora', credential: 'CHANGE_THIS_PASSWORD' }
```

## Backups

Everything lives in `~/echora-data`: back up `echora.db` (use `sqlite3 echora.db ".backup b.db"` while
running) and the `uploads/` folder.
