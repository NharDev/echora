<p align="center">
  <img src="client/logo.svg" width="96" alt="Echora logo">
</p>

<h1 align="center">Echora</h1>

<p align="center">
  <b>Fast, light voice and chat for groups.</b><br>
  Group chats, voice and video calls, screen sharing, GIFs and a soundboard, in a 1.5&nbsp;MB desktop app.<br>
  Free and open source. Run it yourself, close to your friends.
</p>

<p align="center">
  <a href="https://github.com/NharDev/echora/releases/latest"><b>⬇ Download for Windows</b></a> ·
  <a href="https://nhardev.github.io/echora/">Website</a> ·
  <a href="#run-your-own-server">Run your own server</a> ·
  <a href="#how-it-works">How it works</a>
</p>

---

## Why Echora?

Most chat apps are heavy: a 100 MB+ download, hundreds of megabytes of RAM, and servers on another continent.
Echora takes the opposite approach:

| | Echora |
|---|---|
| **Installer** | ~1.5 MB (Tauri + the system WebView, no bundled Chromium) |
| **Server** | One Rust binary + one SQLite file. No external database, no Redis, no Docker required |
| **Voice latency** | Calls go peer to peer. Put the server near your users (we use Israel) and signalling is a few ms away |
| **Privacy** | Calls never pass through the server, passwords are Argon2id hashes, all code is public |

It was built for a specific community (friends in northern Israel who wanted fast calls without lag), but it works anywhere.

## Features

**Groups & channels**
- Create groups, invite people with a 7-character code, reset the code any time
- Text channels and voice channels; owners can create, rename and delete them
- Member list with online / idle / do-not-disturb / offline status
- Group settings: rename, manage channels, kick members, transfer ownership, delete group

**Friends & DMs**
- Add friends by username, accept / ignore / cancel requests
- One-to-one direct messages with their own voice/video call that rings the other person

**Chat**
- Real-time messages over a single WebSocket, typing indicators, unread markers
- Reply, edit (↑ to edit your last message), delete, emoji reactions
- Markdown: `**bold**`, `*italic*`, `~~strike~~`, `` `code` ``, code blocks, `> quotes`, `||spoilers||`
- @mentions with highlight and notification
- File uploads up to 10 MB (images, video, audio, documents) by button, drag-and-drop or paste
- GIF picker: categories, trending, search with endless scrolling, and favorites saved to your account (or paste any GIF link)
- Search messages in a group
- Desktop notifications for DMs and mentions

**Voice & video**
- Voice channels with speaking indicators, mute / deafen, per-user volume
- Camera video and screen sharing (up to 1080p 60 fps, with system audio)
- Noise suppression, echo cancellation, automatic gain (each can be switched off)
- Voice activity with adjustable sensitivity, or push-to-talk with any key
- Soundboard: 8 built-in sounds everyone in the call hears
- Mic test and camera preview in settings

**App**
- Discord-style dark theme, plus Midnight and Light themes, font scaling and compact mode
- Full settings: account, profile (avatar, colour, about me), privacy & safety, voice & video,
  notifications, appearance, keybinds, advanced (choose a different server)
- Change password, log out every other device
- Animated loading screen, keyboard shortcuts (Ctrl+Shift+M mute, Ctrl+Shift+D deafen)

## Download

Grab `Echora-Setup.exe` from the [latest release](https://github.com/NharDev/echora/releases/latest).
The installer is per-user (no admin rights needed), closes a running Echora by itself, and adds Start menu and desktop shortcuts. Uninstall from **Settings → Apps**; it removes everything it installed.

> The installer is not code-signed yet, so Windows SmartScreen may say "Windows protected your PC".
> Click **More info → Run anyway**. You can always build it yourself from this repo instead.

On first start, open **Settings → Advanced** and enter the address of the Echora server you want to use.
You can also use Echora in any browser at `https://your-server/app/`.

## Run your own server

You need [Rust](https://rustup.rs) (stable).

```bash
git clone https://github.com/NharDev/echora
cd echora/server
cargo build --release
./target/release/echora-server
```

Open <http://localhost:7300> for the website and <http://localhost:7300/app/> for the app.

### Configuration (environment variables)

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `7300` | HTTP / WebSocket port |
| `ECHORA_DB` | `echora.db` | SQLite database file |
| `ECHORA_UPLOADS` | `uploads` | Folder for uploaded files |
| `ECHORA_CLIENT` | `../client` | Folder with the web app (served at `/app/`) |
| `ECHORA_SITE` | `../site` | Folder with the website (served at `/`) |
| `GIPHY_KEY` | *(empty)* | GIPHY API key; enables GIF search |

### Docker

```bash
docker build -t echora .
docker run -d -p 7300:7300 -v echora-data:/data --name echora echora
```

### Putting it on the internet

See **[docs/DEPLOY.md](docs/DEPLOY.md)** for a full walkthrough on a free Oracle Cloud VM
(including HTTPS with Caddy, which browsers require for microphone access, and a TURN server for
people behind strict NATs).

## Build the desktop app

```bash
cd desktop
npm install
npm run icons      # generates icons from client/logo.svg
npm run build      # -> src-tauri/target/release/bundle/nsis/Echora_x.y.z_x64-setup.exe
```

Needs Rust, Node.js 18+ and, on Windows, the WebView2 runtime (already part of Windows 10/11).
Tagging a commit `v*` also builds the installer on GitHub Actions and attaches it to a release.

## How it works

```
 ┌─────────────┐   WebSocket (chat, presence,   ┌──────────────────────┐
 │  Echora app │ ◄──── friends, signalling) ───►│  echora-server (Rust) │
 │ (Tauri/web) │        HTTPS (auth, uploads)    │  axum + tokio + SQLite│
 └──────┬──────┘                                 └──────────────────────┘
        │  WebRTC (DTLS-SRTP), peer to peer:
        │  voice, camera, screen share
 ┌──────▼──────┐
 │ friend's app│
 └─────────────┘
```

- **Server** (`server/src/main.rs`): one file. Accounts, sessions, groups, channels, messages,
  reactions, friends and DMs live in SQLite (WAL mode). Live state (who is online, who is in which
  voice channel) lives in memory. Every client keeps one WebSocket; events are small JSON objects.
- **Voice/video** is a WebRTC *mesh*: each person in a call connects directly to every other person,
  using the "perfect negotiation" pattern so screen share and camera can be added or removed mid-call.
  The server only relays the connection setup. A mesh works best up to roughly 6–8 people in one call;
  an SFU such as LiveKit is the planned path for bigger rooms.
- **Client** (`client/`): plain HTML/CSS/JS, no framework and no build step, so it loads instantly.
  Sounds are synthesised with WebAudio, so there are no audio files to ship.
- **Desktop** (`desktop/`): a Tauri 2 shell around the same client.

## Security

- Passwords: Argon2id with a random salt per user. Login is rate-limited per username.
- Sessions: random 256-bit tokens. Changing your password signs out every other device.
- Calls: WebRTC is always encrypted (DTLS-SRTP) and goes peer to peer, so the server cannot listen in.
- Uploads: only known media/document types keep their extension; anything else (HTML, SVG, EXE…) is
  stored as `.bin` and served as a download, so uploads can't run code on the site.
- Run the server behind HTTPS (see the deploy guide) so the WebSocket and logins are encrypted too.

Found a problem? See [SECURITY.md](SECURITY.md).

## Roadmap

- [ ] SFU (LiveKit) mode for large voice rooms
- [ ] End-to-end encrypted DMs (MLS)
- [ ] Roles and per-channel permissions
- [ ] Two-factor authentication
- [ ] Mobile apps (Tauri mobile)
- [ ] Signed Windows installer and auto-update

## Contributing

Pull requests are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

## License

[MIT](LICENSE). Echora is an independent project and is not affiliated with Discord or any other company.
