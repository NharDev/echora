# Contributing to Echora

Thanks for helping! A few ground rules keep the project small and fast.

## Layout

| Folder | What's in it |
|---|---|
| `server/` | The Rust server (`src/main.rs`). One file on purpose. |
| `client/` | The app: `index.html`, `style.css` + `more.css`, `app.js` (core), `settings.js` (settings pages), `sounds.js` (synthesised sounds). |
| `desktop/` | Tauri 2 wrapper that turns `client/` into a Windows app. |
| `site/` | The download website. |
| `docs/` | Deployment guide. |

## Running locally

```bash
cd server && cargo run --release
# open http://localhost:7300/app/ in two different browsers (or one normal + one private window)
```

The client has no build step: edit a file in `client/` and reload the page.

## Guidelines

- **Keep it light.** No frontend frameworks or bundlers in `client/`. New dependencies in the server need a good reason.
- **Server is the authority.** Every WebSocket handler must check that the user may do the thing (member of the group, owner, author…). Never trust the client.
- **Test with two users.** Most bugs only show up when a second person is online or in the call.
- Run `cargo clippy` and `cargo fmt` before sending a PR to the server.
- Keep the WebSocket protocol backwards compatible where you can: add fields rather than renaming them.

## Protocol cheat sheet

Client → server events (`{"t": "...", ...}`): `create_group`, `join_group`, `leave_group`, `update_group`,
`new_invite`, `transfer_group`, `delete_group`, `kick`, `create_channel`, `update_channel`, `delete_channel`,
`send`, `edit`, `delete`, `react`, `history`, `search`, `typing`, `update_profile`, `friend_add`,
`friend_accept`, `friend_remove`, `open_dm`, `voice_join`, `voice_leave`, `signal`, `sound`, `vflags`.

Server → client events: `ready`, `me`, `user`, `friends`, `group`, `group_gone`, `member_join`,
`member_leave`, `message`, `message_update`, `message_delete`, `history`, `search`, `typing`, `voice`,
`voice_peers`, `peer_left`, `signal`, `sound`, `ring`, `toast`, `error`.
