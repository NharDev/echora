// Echora realtime server.
// One WebSocket per client carries chat, presence, friends, DMs, voice-room state and
// WebRTC signalling. A few HTTP routes handle auth, uploads and account changes.
use argon2::{
    password_hash::{rand_core::OsRng, PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use axum::{
    body::Bytes,
    extract::{
        ws::{Message, WebSocket, WebSocketUpgrade},
        DefaultBodyLimit, Query, State,
    },
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::{get, post},
    Json, Router,
};
use futures::{SinkExt, StreamExt};
use rand::Rng;
use rusqlite::{params, Connection, OptionalExtension};
use serde::Deserialize;
use serde_json::{json, Value};
use std::{
    collections::{HashMap, HashSet},
    path::PathBuf,
    sync::{Arc, Mutex},
    time::{SystemTime, UNIX_EPOCH},
};
use tokio::sync::mpsc;
use tower_http::{cors::CorsLayer, services::ServeDir};

type Tx = mpsc::UnboundedSender<String>;

struct Inner {
    db: Connection,
    conns: HashMap<i64, Vec<(u64, Tx)>>,
    voice: HashMap<i64, Vec<i64>>,
    user_voice: HashMap<i64, i64>,
    flags: HashMap<i64, Value>,
    fails: HashMap<String, (u32, u64)>,
    rate: HashMap<i64, (u64, u32)>,
    next: u64,
}

#[derive(Clone)]
struct App(Arc<Mutex<Inner>>, Arc<PathBuf>);

const MAX_UPLOAD: usize = 10 * 1024 * 1024;
const STATUSES: [&str; 4] = ["online", "idle", "dnd", "invisible"];
const SAFE_EXT: [&str; 16] = ["png", "jpg", "jpeg", "gif", "webp", "mp4", "webm", "mov", "mp3", "ogg", "wav", "m4a", "pdf", "txt", "zip", "7z"];

fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_millis() as u64
}
fn rand_hex(n: usize) -> String {
    let mut r = rand::thread_rng();
    (0..n).map(|_| format!("{:02x}", r.gen::<u8>())).collect()
}
fn invite_code() -> String {
    const A: &[u8] = b"ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let mut r = rand::thread_rng();
    (0..7).map(|_| A[r.gen_range(0..A.len())] as char).collect()
}
fn clip(s: &str, n: usize) -> String {
    s.trim().chars().take(n).collect()
}
fn hash_pw(p: &str) -> String {
    Argon2::default().hash_password(p.as_bytes(), &SaltString::generate(&mut OsRng)).unwrap().to_string()
}
fn check_pw(p: &str, h: &str) -> bool {
    PasswordHash::new(h).map(|x| Argon2::default().verify_password(p.as_bytes(), &x).is_ok()).unwrap_or(false)
}

#[tokio::main]
async fn main() {
    let db = Connection::open(std::env::var("ECHORA_DB").unwrap_or_else(|_| "echora.db".into())).unwrap();
    db.execute_batch(
        "PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
        CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, pass TEXT, color INTEGER, created INTEGER);
        CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER, created INTEGER);
        CREATE TABLE IF NOT EXISTS groups_(id INTEGER PRIMARY KEY, name TEXT, code TEXT UNIQUE, owner INTEGER);
        CREATE TABLE IF NOT EXISTS members(group_id INTEGER, user_id INTEGER, PRIMARY KEY(group_id,user_id));
        CREATE TABLE IF NOT EXISTS channels(id INTEGER PRIMARY KEY, group_id INTEGER, name TEXT, kind TEXT);
        CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, channel_id INTEGER, user_id INTEGER, text TEXT, gif TEXT, ts INTEGER);
        CREATE TABLE IF NOT EXISTS reactions(message_id INTEGER, user_id INTEGER, emoji TEXT, PRIMARY KEY(message_id,user_id,emoji));
        CREATE TABLE IF NOT EXISTS friends(a INTEGER, b INTEGER, status TEXT, PRIMARY KEY(a,b));
        CREATE TABLE IF NOT EXISTS gif_favs(user_id INTEGER, url TEXT, preview TEXT, w INTEGER, h INTEGER, ts INTEGER, PRIMARY KEY(user_id,url));
        CREATE INDEX IF NOT EXISTS msg_ch ON messages(channel_id,id);",
    )
    .unwrap();
    for m in [
        "ALTER TABLE users ADD COLUMN avatar TEXT DEFAULT ''",
        "ALTER TABLE users ADD COLUMN bio TEXT DEFAULT ''",
        "ALTER TABLE users ADD COLUMN status TEXT DEFAULT 'online'",
        "ALTER TABLE groups_ ADD COLUMN dm INTEGER DEFAULT 0",
        "ALTER TABLE messages ADD COLUMN reply INTEGER DEFAULT 0",
        "ALTER TABLE messages ADD COLUMN file TEXT DEFAULT ''",
        "ALTER TABLE messages ADD COLUMN edited INTEGER DEFAULT 0",
        "ALTER TABLE messages ADD COLUMN pinned INTEGER DEFAULT 0",
    ] {
        let _ = db.execute(m, []);
    }
    let uploads = PathBuf::from(std::env::var("ECHORA_UPLOADS").unwrap_or_else(|_| "uploads".into()));
    std::fs::create_dir_all(&uploads).unwrap();
    let state = App(
        Arc::new(Mutex::new(Inner {
            db,
            conns: HashMap::new(),
            voice: HashMap::new(),
            user_voice: HashMap::new(),
            flags: HashMap::new(),
            fails: HashMap::new(),
            rate: HashMap::new(),
            next: 0,
        })),
        Arc::new(uploads.clone()),
    );
    let root = concat!(env!("CARGO_MANIFEST_DIR"), "/..");
    let client = std::env::var("ECHORA_CLIENT").unwrap_or_else(|_| format!("{root}/client"));
    let site = std::env::var("ECHORA_SITE").unwrap_or_else(|_| format!("{root}/site"));
    let app = Router::new()
        .route("/api/register", post(register))
        .route("/api/login", post(login))
        .route("/api/logout", post(logout))
        .route("/api/logout_all", post(logout_all))
        .route("/api/password", post(password))
        .route("/api/upload", post(upload).layer(DefaultBodyLimit::max(MAX_UPLOAD)))
        .route("/api/config", get(config))
        .route("/ws", get(ws))
        .nest_service("/uploads", ServeDir::new(uploads))
        .nest_service("/app", ServeDir::new(client))
        .fallback_service(ServeDir::new(site))
        .layer(CorsLayer::permissive())
        .with_state(state);
    let port = std::env::var("PORT").unwrap_or_else(|_| "7300".into());
    let l = tokio::net::TcpListener::bind(format!("0.0.0.0:{port}")).await.unwrap();
    println!("Echora server on http://localhost:{port}  (app: /app/)");
    axum::serve(l, app).await.unwrap();
}

// ---------------- HTTP ----------------
async fn config() -> Json<Value> {
    Json(json!({ "giphy": std::env::var("GIPHY_KEY").unwrap_or_default(), "version": env!("CARGO_PKG_VERSION"), "maxUpload": MAX_UPLOAD }))
}

type Reply = (StatusCode, Json<Value>);
fn err(code: StatusCode, m: &str) -> Reply {
    (code, Json(json!({ "error": m })))
}
fn bearer(h: &HeaderMap) -> String {
    h.get("authorization").and_then(|v| v.to_str().ok()).unwrap_or("").trim_start_matches("Bearer ").to_string()
}
fn session_user(g: &Inner, token: &str) -> Option<i64> {
    g.db.query_row("SELECT user_id FROM sessions WHERE token=?", [token], |r| r.get(0)).optional().unwrap_or(None)
}

#[derive(Deserialize)]
struct Cred {
    name: String,
    pass: String,
}

async fn register(State(app): State<App>, Json(c): Json<Cred>) -> Reply {
    let name = c.name.trim().to_string();
    let n = name.chars().count();
    if !(2..=24).contains(&n) || !name.chars().all(|ch| ch.is_alphanumeric() || ch == '_' || ch == '.') {
        return err(StatusCode::BAD_REQUEST, "Username must be 2-24 letters, numbers, _ or .");
    }
    if c.pass.chars().count() < 8 {
        return err(StatusCode::BAD_REQUEST, "Password must be at least 8 characters");
    }
    let pass = c.pass.clone();
    let hash = tokio::task::spawn_blocking(move || hash_pw(&pass)).await.unwrap();
    let g = app.0.lock().unwrap();
    let color = rand::thread_rng().gen_range(0..8);
    if g.db.execute("INSERT INTO users(name,pass,color,created) VALUES(?,?,?,?)", params![name, hash, color, now()]).is_err() {
        return err(StatusCode::CONFLICT, "That username is taken");
    }
    let id = g.db.last_insert_rowid();
    let t = rand_hex(32);
    g.db.execute("INSERT INTO sessions VALUES(?,?,?)", params![t, id, now()]).unwrap();
    (StatusCode::OK, Json(json!({ "token": t, "user": user_obj(&g, id) })))
}

async fn login(State(app): State<App>, Json(c): Json<Cred>) -> Reply {
    let key = c.name.trim().to_lowercase();
    let row: Option<(i64, String)> = {
        let g = app.0.lock().unwrap();
        if let Some((n, t)) = g.fails.get(&key) {
            if *n >= 5 && now() - t < 60_000 {
                return err(StatusCode::TOO_MANY_REQUESTS, "Too many attempts, wait a minute");
            }
        }
        g.db.query_row("SELECT id,pass FROM users WHERE name=?", [&key], |r| Ok((r.get(0)?, r.get(1)?))).optional().unwrap_or(None)
    };
    let pass = c.pass.clone();
    let stored = row.as_ref().map(|r| r.1.clone());
    let ok = tokio::task::spawn_blocking(move || stored.map(|h| check_pw(&pass, &h)).unwrap_or(false)).await.unwrap();
    let mut g = app.0.lock().unwrap();
    if !ok {
        let e = g.fails.entry(key).or_insert((0, 0));
        e.0 += 1;
        e.1 = now();
        return err(StatusCode::UNAUTHORIZED, "Wrong username or password");
    }
    g.fails.remove(&key);
    let id = row.unwrap().0;
    let t = rand_hex(32);
    g.db.execute("INSERT INTO sessions VALUES(?,?,?)", params![t, id, now()]).unwrap();
    (StatusCode::OK, Json(json!({ "token": t, "user": user_obj(&g, id) })))
}

async fn logout(State(app): State<App>, h: HeaderMap) -> Reply {
    let g = app.0.lock().unwrap();
    g.db.execute("DELETE FROM sessions WHERE token=?", [bearer(&h)]).ok();
    (StatusCode::OK, Json(json!({ "ok": true })))
}

async fn logout_all(State(app): State<App>, h: HeaderMap) -> Reply {
    let g = app.0.lock().unwrap();
    let t = bearer(&h);
    let Some(uid) = session_user(&g, &t) else { return err(StatusCode::UNAUTHORIZED, "Not signed in") };
    let n = g.db.execute("DELETE FROM sessions WHERE user_id=? AND token<>?", params![uid, t]).unwrap_or(0);
    (StatusCode::OK, Json(json!({ "ok": true, "removed": n })))
}

#[derive(Deserialize)]
struct PwChange {
    old: String,
    new: String,
}
async fn password(State(app): State<App>, h: HeaderMap, Json(p): Json<PwChange>) -> Reply {
    let t = bearer(&h);
    let (uid, stored): (i64, String) = {
        let g = app.0.lock().unwrap();
        let Some(uid) = session_user(&g, &t) else { return err(StatusCode::UNAUTHORIZED, "Not signed in") };
        (uid, g.db.query_row("SELECT pass FROM users WHERE id=?", [uid], |r| r.get(0)).unwrap())
    };
    if p.new.chars().count() < 8 {
        return err(StatusCode::BAD_REQUEST, "New password must be at least 8 characters");
    }
    let (old, new) = (p.old.clone(), p.new.clone());
    let res = tokio::task::spawn_blocking(move || if check_pw(&old, &stored) { Some(hash_pw(&new)) } else { None }).await.unwrap();
    let Some(hash) = res else { return err(StatusCode::UNAUTHORIZED, "Current password is wrong") };
    let g = app.0.lock().unwrap();
    g.db.execute("UPDATE users SET pass=? WHERE id=?", params![hash, uid]).unwrap();
    g.db.execute("DELETE FROM sessions WHERE user_id=? AND token<>?", params![uid, t]).ok();
    (StatusCode::OK, Json(json!({ "ok": true })))
}

#[derive(Deserialize)]
struct UpQ {
    name: Option<String>,
}
async fn upload(State(app): State<App>, h: HeaderMap, Query(q): Query<UpQ>, body: Bytes) -> Reply {
    if session_user(&app.0.lock().unwrap(), &bearer(&h)).is_none() {
        return err(StatusCode::UNAUTHORIZED, "Not signed in");
    }
    if body.is_empty() || body.len() > MAX_UPLOAD {
        return err(StatusCode::PAYLOAD_TOO_LARGE, "Files can be up to 10 MB");
    }
    let name = clip(&q.name.unwrap_or_else(|| "file".into()), 120).replace(['/', '\\'], "_");
    let ext = name.rsplit('.').next().unwrap_or("").to_lowercase();
    // Only known media/doc types keep their extension; anything else (html, svg, exe…) is served as a download.
    let ext = if SAFE_EXT.contains(&ext.as_str()) { ext } else { "bin".into() };
    let file = format!("{}.{}", rand_hex(12), ext);
    if tokio::fs::write(app.1.join(&file), &body).await.is_err() {
        return err(StatusCode::INTERNAL_SERVER_ERROR, "Couldn't save the file");
    }
    let kind = match ext.as_str() {
        "png" | "jpg" | "jpeg" | "gif" | "webp" => "image",
        "mp4" | "webm" | "mov" => "video",
        "mp3" | "ogg" | "wav" | "m4a" => "audio",
        _ => "file",
    };
    (StatusCode::OK, Json(json!({ "url": format!("/uploads/{file}"), "name": name, "size": body.len(), "kind": kind })))
}

// ---------------- WebSocket ----------------
#[derive(Deserialize)]
struct WsQ {
    token: String,
}

async fn ws(State(app): State<App>, Query(q): Query<WsQ>, up: WebSocketUpgrade) -> Response {
    let uid = session_user(&app.0.lock().unwrap(), &q.token);
    match uid {
        None => StatusCode::UNAUTHORIZED.into_response(),
        Some(uid) => up.max_message_size(256 * 1024).on_upgrade(move |s| client(app, uid, s)).into_response(),
    }
}

async fn client(app: App, uid: i64, sock: WebSocket) {
    let (mut sink, mut stream) = sock.split();
    let (tx, mut rx) = mpsc::unbounded_channel::<String>();
    let cid = {
        let mut g = app.0.lock().unwrap();
        g.next += 1;
        let cid = g.next;
        let first = !g.conns.contains_key(&uid);
        g.conns.entry(uid).or_default().push((cid, tx.clone()));
        let _ = tx.send(ready(&g, uid).to_string());
        if first {
            user_changed(&g, uid);
        }
        cid
    };
    let writer = tokio::spawn(async move {
        while let Some(m) = rx.recv().await {
            if sink.send(Message::Text(m)).await.is_err() {
                break;
            }
        }
    });
    while let Some(Ok(msg)) = stream.next().await {
        if let Message::Text(t) = msg {
            if let Ok(v) = serde_json::from_str::<Value>(&t) {
                let mut g = app.0.lock().unwrap();
                // simple flood guard: 40 events per 2 s window (signalling is chatty, so be generous)
                let w = g.rate.entry(uid).or_insert((now(), 0));
                if now() - w.0 > 2000 {
                    *w = (now(), 0);
                }
                w.1 += 1;
                if w.1 > 120 {
                    continue;
                }
                handle(&mut g, uid, &tx, &v);
            }
        }
    }
    writer.abort();
    let mut g = app.0.lock().unwrap();
    let mut last = false;
    if let Some(v) = g.conns.get_mut(&uid) {
        v.retain(|(c, _)| *c != cid);
        last = v.is_empty();
    }
    if last {
        g.conns.remove(&uid);
        voice_leave(&mut g, uid);
        user_changed(&g, uid);
    }
}

// ---------------- helpers ----------------
fn to_user(g: &Inner, uid: i64, v: &Value) {
    if let Some(cs) = g.conns.get(&uid) {
        let s = v.to_string();
        for (_, tx) in cs {
            let _ = tx.send(s.clone());
        }
    }
}
fn col<T: rusqlite::types::FromSql>(g: &Inner, sql: &str, p: impl rusqlite::Params) -> Vec<T> {
    let mut st = g.db.prepare_cached(sql).unwrap();
    let v = st.query_map(p, |r| r.get(0)).unwrap().flatten().collect();
    v
}
fn members(g: &Inner, gid: i64) -> Vec<i64> {
    col(g, "SELECT user_id FROM members WHERE group_id=?", [gid])
}
fn groups_of(g: &Inner, uid: i64) -> Vec<i64> {
    col(g, "SELECT group_id FROM members WHERE user_id=?", [uid])
}
fn to_group(g: &Inner, gid: i64, except: i64, v: &Value) {
    for u in members(g, gid) {
        if u != except {
            to_user(g, u, v);
        }
    }
}
fn is_owner(g: &Inner, gid: i64, uid: i64) -> bool {
    g.db.query_row("SELECT owner FROM groups_ WHERE id=? AND dm=0", [gid], |r| r.get::<_, i64>(0)).map(|o| o == uid).unwrap_or(false)
}
/// Everyone who can see this user's presence: group mates and friends (incl. pending).
fn contacts(g: &Inner, uid: i64) -> HashSet<i64> {
    let mut s: HashSet<i64> = col(g, "SELECT DISTINCT m2.user_id FROM members m1 JOIN members m2 ON m1.group_id=m2.group_id WHERE m1.user_id=?", [uid]).into_iter().collect();
    s.extend(col::<i64>(g, "SELECT b FROM friends WHERE a=? UNION SELECT a FROM friends WHERE b=?", [uid, uid]));
    s.remove(&uid);
    s
}
fn user_obj(g: &Inner, uid: i64) -> Value {
    g.db.query_row("SELECT name,color,avatar,bio,status FROM users WHERE id=?", [uid], |r| {
        let status: String = r.get(4)?;
        let connected = g.conns.contains_key(&uid);
        let shown = if !connected || status == "invisible" { "offline".to_string() } else { status };
        Ok(json!({ "id": uid, "name": r.get::<_, String>(0)?, "color": r.get::<_, i64>(1)?, "avatar": r.get::<_, String>(2)?,
                   "bio": r.get::<_, String>(3)?, "status": shown, "online": shown != "offline" }))
    })
    .unwrap_or(json!({ "id": uid, "name": "deleted", "color": 0, "status": "offline" }))
}
fn me_obj(g: &Inner, uid: i64) -> Value {
    let mut o = user_obj(g, uid);
    o["status"] = json!(g.db.query_row("SELECT status FROM users WHERE id=?", [uid], |r| r.get::<_, String>(0)).unwrap_or_default());
    o
}
fn user_changed(g: &Inner, uid: i64) {
    let v = json!({ "t": "user", "user": user_obj(g, uid) });
    for u in contacts(g, uid) {
        to_user(g, u, &v);
    }
    to_user(g, uid, &json!({ "t": "me", "user": me_obj(g, uid) }));
}
fn voice_users(g: &Inner, ch: i64) -> Value {
    let us: Vec<Value> = g.voice.get(&ch).map(|v| v.iter().map(|u| {
        let mut o = g.flags.get(u).cloned().unwrap_or(json!({}));
        o["id"] = json!(u);
        o
    }).collect()).unwrap_or_default();
    json!(us)
}
fn group_obj(g: &Inner, gid: i64) -> Value {
    let (name, code, owner, dm): (String, String, i64, i64) =
        g.db.query_row("SELECT name,code,owner,dm FROM groups_ WHERE id=?", [gid], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?))).unwrap();
    let mut st = g.db.prepare_cached("SELECT id,name,kind FROM channels WHERE group_id=? ORDER BY id").unwrap();
    let chans: Vec<(i64, String, String)> = st.query_map([gid], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).unwrap().flatten().collect();
    let mut voice = serde_json::Map::new();
    for (id, _, k) in &chans {
        if k == "voice" {
            voice.insert(id.to_string(), voice_users(g, *id));
        }
    }
    json!({
        "id": gid, "name": name, "code": if dm == 1 { String::new() } else { code }, "owner": owner, "dm": dm == 1,
        "channels": chans.iter().map(|(i, n, k)| json!({"id": i, "name": n, "kind": k})).collect::<Vec<_>>(),
        "members": members(g, gid).into_iter().map(|u| user_obj(g, u)).collect::<Vec<_>>(),
        "voice": voice,
    })
}
fn friends_list(g: &Inner, uid: i64) -> Value {
    let mut st = g.db.prepare_cached("SELECT a,b,status FROM friends WHERE a=? OR b=?").unwrap();
    let rows: Vec<(i64, i64, String)> = st.query_map([uid, uid], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?))).unwrap().flatten().collect();
    json!(rows.into_iter().map(|(a, b, s)| {
        let other = if a == uid { b } else { a };
        let kind = if s == "friends" { "friend" } else if a == uid { "outgoing" } else { "incoming" };
        json!({ "user": user_obj(g, other), "kind": kind })
    }).collect::<Vec<_>>())
}
fn favs(g: &Inner, uid: i64) -> Value {
    let mut st = g.db.prepare_cached("SELECT url,preview,w,h FROM gif_favs WHERE user_id=? ORDER BY ts DESC").unwrap();
    let v: Vec<Value> = st.query_map([uid], |r| Ok(json!({ "url": r.get::<_, String>(0)?, "preview": r.get::<_, String>(1)?, "w": r.get::<_, i64>(2)?, "h": r.get::<_, i64>(3)? }))).unwrap().flatten().collect();
    json!(v)
}
fn send_friends(g: &Inner, uid: i64) {
    to_user(g, uid, &json!({ "t": "friends", "list": friends_list(g, uid) }));
}
fn ready(g: &Inner, uid: i64) -> Value {
    json!({ "t": "ready", "me": me_obj(g, uid), "friends": friends_list(g, uid), "favs": favs(g, uid),
            "groups": groups_of(g, uid).into_iter().map(|x| group_obj(g, x)).collect::<Vec<_>>() })
}
fn chan_info(g: &Inner, ch: i64, uid: i64) -> Option<(i64, String)> {
    g.db.query_row(
        "SELECT c.group_id,c.kind FROM channels c JOIN members m ON m.group_id=c.group_id AND m.user_id=? WHERE c.id=?",
        params![uid, ch],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )
    .optional()
    .unwrap_or(None)
}
fn chan_group(g: &Inner, ch: i64) -> i64 {
    g.db.query_row("SELECT group_id FROM channels WHERE id=?", [ch], |r| r.get(0)).unwrap_or(0)
}
fn voice_broadcast(g: &Inner, ch: i64) {
    to_group(g, chan_group(g, ch), 0, &json!({ "t": "voice", "channel": ch, "users": voice_users(g, ch) }));
}
fn voice_leave(g: &mut Inner, uid: i64) {
    g.flags.remove(&uid);
    if let Some(ch) = g.user_voice.remove(&uid) {
        if let Some(v) = g.voice.get_mut(&ch) {
            v.retain(|u| *u != uid);
            for u in v.clone() {
                to_user(g, u, &json!({ "t": "peer_left", "user": uid }));
            }
        }
        voice_broadcast(g, ch);
    }
}
fn group_refresh(g: &Inner, gid: i64) {
    to_group(g, gid, 0, &json!({ "t": "group", "group": group_obj(g, gid) }));
}
fn msg_obj(g: &Inner, id: i64) -> Value {
    let mut m = g.db.query_row(
        "SELECT m.id,m.channel_id,m.user_id,m.text,m.gif,m.ts,m.reply,m.file,m.edited,m.pinned FROM messages m WHERE m.id=?",
        [id],
        |r| {
            let file: String = r.get(7)?;
            Ok(json!({ "id": r.get::<_, i64>(0)?, "channel": r.get::<_, i64>(1)?, "uid": r.get::<_, i64>(2)?, "text": r.get::<_, String>(3)?,
                "gif": r.get::<_, String>(4)?, "ts": r.get::<_, i64>(5)?, "reply_id": r.get::<_, i64>(6)?,
                "file": serde_json::from_str::<Value>(&file).unwrap_or(Value::Null), "edited": r.get::<_, i64>(8)? == 1, "pinned": r.get::<_, i64>(9)? == 1 }))
        },
    )
    .unwrap_or(Value::Null);
    if m.is_null() {
        return m;
    }
    m["user"] = user_obj(g, m["uid"].as_i64().unwrap());
    let rid = m["reply_id"].as_i64().unwrap_or(0);
    if rid > 0 {
        m["reply"] = g.db.query_row("SELECT user_id,text,gif,file FROM messages WHERE id=?", [rid], |r| {
            let (u, t, gif, f): (i64, String, String, String) = (r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?);
            let snippet = if !t.is_empty() { clip(&t, 120) } else if !gif.is_empty() { "GIF".into() } else if !f.is_empty() { "Attachment".into() } else { String::new() };
            Ok(json!({ "id": rid, "uid": u, "text": snippet }))
        }).unwrap_or(json!({ "id": rid, "deleted": true }));
    }
    let mut st = g.db.prepare_cached("SELECT emoji,user_id FROM reactions WHERE message_id=? ORDER BY rowid").unwrap();
    let rs: Vec<(String, i64)> = st.query_map([id], |r| Ok((r.get(0)?, r.get(1)?))).unwrap().flatten().collect();
    let mut order: Vec<String> = vec![];
    let mut map: HashMap<String, Vec<i64>> = HashMap::new();
    for (e, u) in rs {
        if !map.contains_key(&e) {
            order.push(e.clone());
        }
        map.entry(e).or_default().push(u);
    }
    m["reactions"] = json!(order.into_iter().map(|e| json!({ "emoji": e, "users": map[&e] })).collect::<Vec<_>>());
    m
}
fn msg_channel(g: &Inner, id: i64) -> Option<(i64, i64)> {
    g.db.query_row("SELECT channel_id,user_id FROM messages WHERE id=?", [id], |r| Ok((r.get(0)?, r.get(1)?))).optional().unwrap_or(None)
}
fn find_user(g: &Inner, name: &str) -> Option<i64> {
    g.db.query_row("SELECT id FROM users WHERE name=?", [name], |r| r.get(0)).optional().unwrap_or(None)
}
fn shares_group(g: &Inner, a: i64, b: i64) -> bool {
    g.db.query_row("SELECT 1 FROM members m1 JOIN members m2 ON m1.group_id=m2.group_id WHERE m1.user_id=? AND m2.user_id=? LIMIT 1", [a, b], |_| Ok(())).is_ok()
}
fn are_friends(g: &Inner, a: i64, b: i64) -> bool {
    g.db.query_row("SELECT 1 FROM friends WHERE ((a=? AND b=?) OR (a=? AND b=?)) AND status='friends'", [a, b, b, a], |_| Ok(())).is_ok()
}

fn handle(g: &mut Inner, uid: i64, me: &Tx, v: &Value) {
    let s = |k: &str| v[k].as_str().unwrap_or("").trim().to_string();
    let n = |k: &str| v[k].as_i64().unwrap_or(0);
    let send = |x: Value| {
        let _ = me.send(x.to_string());
    };
    match v["t"].as_str().unwrap_or("") {
        // ----- groups -----
        "create_group" => {
            let name = clip(&s("name"), 40);
            if name.is_empty() {
                return;
            }
            g.db.execute("INSERT INTO groups_(name,code,owner) VALUES(?,?,?)", params![name, invite_code(), uid]).unwrap();
            let gid = g.db.last_insert_rowid();
            g.db.execute("INSERT INTO members VALUES(?,?)", params![gid, uid]).unwrap();
            for (nm, k) in [("general", "text"), ("gifs-and-clips", "text"), ("Lounge", "voice"), ("Gaming", "voice")] {
                g.db.execute("INSERT INTO channels(group_id,name,kind) VALUES(?,?,?)", params![gid, nm, k]).unwrap();
            }
            send(json!({ "t": "group", "group": group_obj(g, gid), "select": true }));
        }
        "join_group" => {
            let code = s("code").to_uppercase();
            let gid: Option<i64> = g.db.query_row("SELECT id FROM groups_ WHERE code=? AND dm=0", [&code], |r| r.get(0)).optional().unwrap_or(None);
            let Some(gid) = gid else {
                return send(json!({ "t": "error", "error": "That invite code doesn't exist" }));
            };
            let new = g.db.execute("INSERT OR IGNORE INTO members VALUES(?,?)", params![gid, uid]).unwrap_or(0) > 0;
            to_user(g, uid, &json!({ "t": "group", "group": group_obj(g, gid), "select": true }));
            if new {
                to_group(g, gid, uid, &json!({ "t": "member_join", "group": gid, "user": user_obj(g, uid) }));
            }
        }
        "leave_group" => {
            let gid = n("group");
            if is_owner(g, gid, uid) {
                return send(json!({ "t": "error", "error": "Owners can't leave. Delete the group or give it away first." }));
            }
            if g.db.execute("DELETE FROM members WHERE group_id=? AND user_id=?", params![gid, uid]).unwrap_or(0) > 0 {
                if g.user_voice.get(&uid).map(|c| chan_group(g, *c)) == Some(gid) {
                    voice_leave(g, uid);
                }
                to_group(g, gid, 0, &json!({ "t": "member_leave", "group": gid, "user": uid }));
                send(json!({ "t": "group_gone", "group": gid }));
            }
        }
        "update_group" => {
            let gid = n("group");
            let name = clip(&s("name"), 40);
            if !is_owner(g, gid, uid) || name.is_empty() {
                return;
            }
            g.db.execute("UPDATE groups_ SET name=? WHERE id=?", params![name, gid]).unwrap();
            group_refresh(g, gid);
        }
        "new_invite" => {
            let gid = n("group");
            if is_owner(g, gid, uid) {
                g.db.execute("UPDATE groups_ SET code=? WHERE id=?", params![invite_code(), gid]).unwrap();
                group_refresh(g, gid);
            }
        }
        "transfer_group" => {
            let (gid, to) = (n("group"), n("user"));
            if is_owner(g, gid, uid) && members(g, gid).contains(&to) {
                g.db.execute("UPDATE groups_ SET owner=? WHERE id=?", params![to, gid]).unwrap();
                group_refresh(g, gid);
            }
        }
        "delete_group" => {
            let gid = n("group");
            if !is_owner(g, gid, uid) {
                return;
            }
            let ms = members(g, gid);
            let chans: Vec<i64> = col(g, "SELECT id FROM channels WHERE group_id=?", [gid]);
            for u in &ms {
                if g.user_voice.get(u).map(|c| chans.contains(c)).unwrap_or(false) {
                    voice_leave(g, *u);
                }
            }
            for c in &chans {
                g.db.execute("DELETE FROM reactions WHERE message_id IN (SELECT id FROM messages WHERE channel_id=?)", [c]).ok();
                g.db.execute("DELETE FROM messages WHERE channel_id=?", [c]).ok();
            }
            g.db.execute("DELETE FROM channels WHERE group_id=?", [gid]).ok();
            g.db.execute("DELETE FROM members WHERE group_id=?", [gid]).ok();
            g.db.execute("DELETE FROM groups_ WHERE id=?", [gid]).ok();
            for u in ms {
                to_user(g, u, &json!({ "t": "group_gone", "group": gid }));
            }
        }
        "kick" => {
            let (gid, who) = (n("group"), n("user"));
            if !is_owner(g, gid, uid) || who == uid {
                return;
            }
            if g.db.execute("DELETE FROM members WHERE group_id=? AND user_id=?", params![gid, who]).unwrap_or(0) > 0 {
                if g.user_voice.get(&who).map(|c| chan_group(g, *c)) == Some(gid) {
                    voice_leave(g, who);
                }
                to_user(g, who, &json!({ "t": "group_gone", "group": gid, "kicked": true }));
                to_group(g, gid, 0, &json!({ "t": "member_leave", "group": gid, "user": who }));
            }
        }
        "create_channel" => {
            let gid = n("group");
            let name = clip(&s("name"), 32);
            if !is_owner(g, gid, uid) || name.is_empty() {
                return;
            }
            let kind = if s("kind") == "voice" { "voice" } else { "text" };
            let name = if kind == "text" { name.to_lowercase().replace(' ', "-") } else { name };
            g.db.execute("INSERT INTO channels(group_id,name,kind) VALUES(?,?,?)", params![gid, name, kind]).unwrap();
            group_refresh(g, gid);
        }
        "update_channel" | "delete_channel" => {
            let ch = n("channel");
            let gid = chan_group(g, ch);
            if !is_owner(g, gid, uid) {
                return;
            }
            if v["t"] == "delete_channel" {
                let kind: String = g.db.query_row("SELECT kind FROM channels WHERE id=?", [ch], |r| r.get(0)).unwrap_or_default();
                let same: i64 = g.db.query_row("SELECT COUNT(*) FROM channels WHERE group_id=? AND kind=?", params![gid, kind], |r| r.get(0)).unwrap_or(0);
                if kind == "text" && same <= 1 {
                    return send(json!({ "t": "error", "error": "A group needs at least one text channel" }));
                }
                for u in g.voice.get(&ch).cloned().unwrap_or_default() {
                    voice_leave(g, u);
                }
                g.db.execute("DELETE FROM reactions WHERE message_id IN (SELECT id FROM messages WHERE channel_id=?)", [ch]).ok();
                g.db.execute("DELETE FROM messages WHERE channel_id=?", [ch]).ok();
                g.db.execute("DELETE FROM channels WHERE id=?", [ch]).ok();
            } else {
                let kind: String = g.db.query_row("SELECT kind FROM channels WHERE id=?", [ch], |r| r.get(0)).unwrap_or_default();
                let name = clip(&s("name"), 32);
                if name.is_empty() {
                    return;
                }
                let name = if kind == "text" { name.to_lowercase().replace(' ', "-") } else { name };
                g.db.execute("UPDATE channels SET name=? WHERE id=?", params![name, ch]).unwrap();
            }
            group_refresh(g, gid);
        }
        // ----- messages -----
        "send" => {
            let ch = n("channel");
            let Some((gid, kind)) = chan_info(g, ch, uid) else { return };
            if kind != "text" {
                return;
            }
            let text = clip(v["text"].as_str().unwrap_or(""), 4000);
            let mut gif = clip(&s("gif"), 600);
            if !gif.starts_with("https://") {
                gif.clear();
            }
            let file = &v["file"];
            let file = if file["url"].as_str().map(|u| u.starts_with("/uploads/") && !u.contains("..")).unwrap_or(false) {
                json!({ "url": file["url"], "name": clip(file["name"].as_str().unwrap_or("file"), 120), "size": file["size"].as_i64().unwrap_or(0), "kind": clip(file["kind"].as_str().unwrap_or("file"), 8) }).to_string()
            } else {
                String::new()
            };
            if text.is_empty() && gif.is_empty() && file.is_empty() {
                return;
            }
            let reply = n("reply");
            let reply = if reply > 0 && msg_channel(g, reply).map(|(c, _)| c) == Some(ch) { reply } else { 0 };
            g.db.execute("INSERT INTO messages(channel_id,user_id,text,gif,ts,reply,file) VALUES(?,?,?,?,?,?,?)", params![ch, uid, text, gif, now(), reply, file]).unwrap();
            let m = msg_obj(g, g.db.last_insert_rowid());
            to_group(g, gid, 0, &json!({ "t": "message", "group": gid, "message": m }));
        }
        "edit" => {
            let id = n("id");
            let Some((ch, author)) = msg_channel(g, id) else { return };
            let text = clip(v["text"].as_str().unwrap_or(""), 4000);
            if author != uid || text.is_empty() {
                return;
            }
            g.db.execute("UPDATE messages SET text=?, edited=1 WHERE id=?", params![text, id]).unwrap();
            to_group(g, chan_group(g, ch), 0, &json!({ "t": "message_update", "message": msg_obj(g, id) }));
        }
        "delete" => {
            let id = n("id");
            let Some((ch, author)) = msg_channel(g, id) else { return };
            let gid = chan_group(g, ch);
            if author != uid && !is_owner(g, gid, uid) {
                return;
            }
            g.db.execute("DELETE FROM reactions WHERE message_id=?", [id]).ok();
            g.db.execute("DELETE FROM messages WHERE id=?", [id]).ok();
            to_group(g, gid, 0, &json!({ "t": "message_delete", "id": id, "channel": ch }));
        }
        "react" => {
            let id = n("id");
            let emoji = clip(&s("emoji"), 16);
            let Some((ch, _)) = msg_channel(g, id) else { return };
            if emoji.is_empty() || chan_info(g, ch, uid).is_none() {
                return;
            }
            let removed = g.db.execute("DELETE FROM reactions WHERE message_id=? AND user_id=? AND emoji=?", params![id, uid, emoji]).unwrap_or(0);
            if removed == 0 {
                let kinds: i64 = g.db.query_row("SELECT COUNT(DISTINCT emoji) FROM reactions WHERE message_id=?", [id], |r| r.get(0)).unwrap_or(0);
                if kinds >= 20 {
                    return;
                }
                g.db.execute("INSERT INTO reactions VALUES(?,?,?)", params![id, uid, emoji]).ok();
            }
            to_group(g, chan_group(g, ch), 0, &json!({ "t": "message_update", "message": msg_obj(g, id) }));
        }
        "pin" => {
            let id = n("id");
            let Some((ch, _)) = msg_channel(g, id) else { return };
            let gid = chan_group(g, ch);
            let dm: i64 = g.db.query_row("SELECT dm FROM groups_ WHERE id=?", [gid], |r| r.get(0)).unwrap_or(0);
            let allowed = is_owner(g, gid, uid) || (dm == 1 && members(g, gid).contains(&uid));
            if !allowed {
                return send(json!({ "t": "error", "error": "Only the group owner can pin messages" }));
            }
            let pinned: i64 = g.db.query_row("SELECT COUNT(*) FROM messages WHERE channel_id=? AND pinned=1", [ch], |r| r.get(0)).unwrap_or(0);
            let now_pinned: i64 = g.db.query_row("SELECT pinned FROM messages WHERE id=?", [id], |r| r.get(0)).unwrap_or(0);
            if now_pinned == 0 && pinned >= 50 {
                return send(json!({ "t": "error", "error": "This channel already has 50 pins" }));
            }
            g.db.execute("UPDATE messages SET pinned=1-pinned WHERE id=?", [id]).ok();
            to_group(g, gid, 0, &json!({ "t": "message_update", "message": msg_obj(g, id) }));
        }
        "pins" => {
            let ch = n("channel");
            if chan_info(g, ch, uid).is_none() {
                return;
            }
            let ids: Vec<i64> = col(g, "SELECT id FROM messages WHERE channel_id=? AND pinned=1 ORDER BY id DESC LIMIT 50", [ch]);
            send(json!({ "t": "pins", "channel": ch, "messages": ids.into_iter().map(|i| msg_obj(g, i)).collect::<Vec<_>>() }));
        }
        "history" => {
            let ch = n("channel");
            if chan_info(g, ch, uid).is_none() {
                return;
            }
            let before = if n("before") > 0 { n("before") } else { i64::MAX };
            let ids: Vec<i64> = col(g, "SELECT id FROM messages WHERE channel_id=? AND id<? ORDER BY id DESC LIMIT 50", params![ch, before]);
            let msgs: Vec<Value> = ids.iter().rev().map(|i| msg_obj(g, *i)).collect();
            send(json!({ "t": "history", "channel": ch, "messages": msgs, "more": ids.len() == 50 }));
        }
        "search" => {
            let gid = n("group");
            let q = clip(&s("q"), 100);
            if q.chars().count() < 2 || !members(g, gid).contains(&uid) {
                return;
            }
            let like = format!("%{}%", q.replace('%', "\\%").replace('_', "\\_"));
            let ids: Vec<i64> = col(g, "SELECT m.id FROM messages m JOIN channels c ON c.id=m.channel_id WHERE c.group_id=? AND m.text LIKE ? ESCAPE '\\' ORDER BY m.id DESC LIMIT 25", params![gid, like]);
            send(json!({ "t": "search", "q": q, "results": ids.into_iter().map(|i| msg_obj(g, i)).collect::<Vec<_>>() }));
        }
        "typing" => {
            let ch = n("channel");
            if let Some((gid, _)) = chan_info(g, ch, uid) {
                to_group(g, gid, uid, &json!({ "t": "typing", "channel": ch, "user": uid }));
            }
        }
        // ----- profile -----
        "update_profile" => {
            let status = s("status");
            if STATUSES.contains(&status.as_str()) {
                g.db.execute("UPDATE users SET status=? WHERE id=?", params![status, uid]).ok();
            }
            if v.get("bio").is_some() {
                g.db.execute("UPDATE users SET bio=? WHERE id=?", params![clip(&s("bio"), 190), uid]).ok();
            }
            if v.get("avatar").is_some() {
                let a = s("avatar");
                if a.is_empty() || (a.starts_with("/uploads/") && !a.contains("..")) {
                    g.db.execute("UPDATE users SET avatar=? WHERE id=?", params![a, uid]).ok();
                }
            }
            if v.get("color").is_some() {
                g.db.execute("UPDATE users SET color=? WHERE id=?", params![n("color").clamp(0, 7), uid]).ok();
            }
            user_changed(g, uid);
        }
        "fav_gif" => {
            let url = clip(&s("url"), 600);
            let preview = clip(&s("preview"), 600);
            if !url.starts_with("https://") || !(preview.is_empty() || preview.starts_with("https://")) {
                return;
            }
            let removed = g.db.execute("DELETE FROM gif_favs WHERE user_id=? AND url=?", params![uid, url]).unwrap_or(0);
            if removed == 0 {
                let count: i64 = g.db.query_row("SELECT COUNT(*) FROM gif_favs WHERE user_id=?", [uid], |r| r.get(0)).unwrap_or(0);
                if count >= 500 {
                    return send(json!({ "t": "error", "error": "You can save up to 500 GIFs" }));
                }
                g.db.execute("INSERT INTO gif_favs VALUES(?,?,?,?,?,?)", params![uid, url, preview, n("w").clamp(0, 4000), n("h").clamp(0, 4000), now()]).ok();
            }
            to_user(g, uid, &json!({ "t": "favs", "list": favs(g, uid) }));
        }
        // ----- friends & DMs -----
        "friend_add" => {
            let Some(other) = find_user(g, &s("name")) else {
                return send(json!({ "t": "error", "error": "Hm, didn't work. Double check the username." }));
            };
            if other == uid {
                return send(json!({ "t": "error", "error": "You can't add yourself" }));
            }
            let reverse: Option<String> = g.db.query_row("SELECT status FROM friends WHERE a=? AND b=?", [other, uid], |r| r.get(0)).optional().unwrap_or(None);
            if reverse.is_some() {
                g.db.execute("UPDATE friends SET status='friends' WHERE a=? AND b=?", [other, uid]).ok();
            } else {
                g.db.execute("INSERT OR IGNORE INTO friends VALUES(?,?,'pending')", [uid, other]).ok();
            }
            send(json!({ "t": "toast", "text": "Friend request sent" }));
            send_friends(g, uid);
            send_friends(g, other);
        }
        "friend_accept" => {
            let other = n("user");
            g.db.execute("UPDATE friends SET status='friends' WHERE a=? AND b=?", [other, uid]).ok();
            send_friends(g, uid);
            send_friends(g, other);
        }
        "friend_remove" => {
            let other = n("user");
            g.db.execute("DELETE FROM friends WHERE (a=? AND b=?) OR (a=? AND b=?)", [uid, other, other, uid]).ok();
            send_friends(g, uid);
            send_friends(g, other);
        }
        "open_dm" => {
            let other = n("user");
            if other == uid || !(are_friends(g, uid, other) || shares_group(g, uid, other)) {
                return send(json!({ "t": "error", "error": "You can message friends and people in your groups" }));
            }
            let existing: Option<i64> = g.db.query_row(
                "SELECT g.id FROM groups_ g JOIN members a ON a.group_id=g.id AND a.user_id=? JOIN members b ON b.group_id=g.id AND b.user_id=? WHERE g.dm=1",
                [uid, other], |r| r.get(0)).optional().unwrap_or(None);
            let gid = match existing {
                Some(x) => x,
                None => {
                    g.db.execute("INSERT INTO groups_(name,code,owner,dm) VALUES('',?,?,1)", params![format!("dm-{}", rand_hex(8)), uid]).unwrap();
                    let gid = g.db.last_insert_rowid();
                    for u in [uid, other] {
                        g.db.execute("INSERT INTO members VALUES(?,?)", params![gid, u]).unwrap();
                    }
                    g.db.execute("INSERT INTO channels(group_id,name,kind) VALUES(?,'chat','text')", [gid]).unwrap();
                    g.db.execute("INSERT INTO channels(group_id,name,kind) VALUES(?,'Call','voice')", [gid]).unwrap();
                    to_user(g, other, &json!({ "t": "group", "group": group_obj(g, gid) }));
                    gid
                }
            };
            send(json!({ "t": "group", "group": group_obj(g, gid), "select": true }));
        }
        // ----- voice -----
        "voice_join" => {
            let ch = n("channel");
            let Some((gid, kind)) = chan_info(g, ch, uid) else { return };
            if kind != "voice" {
                return;
            }
            voice_leave(g, uid);
            let peers = g.voice.get(&ch).cloned().unwrap_or_default();
            g.voice.entry(ch).or_default().push(uid);
            g.user_voice.insert(uid, ch);
            g.flags.insert(uid, json!({ "mute": v["mute"].as_bool().unwrap_or(false), "deaf": v["deaf"].as_bool().unwrap_or(false), "screen": false }));
            send(json!({ "t": "voice_peers", "channel": ch, "peers": peers }));
            voice_broadcast(g, ch);
            // ring the other side of a DM when a call starts
            let dm: i64 = g.db.query_row("SELECT dm FROM groups_ WHERE id=?", [gid], |r| r.get(0)).unwrap_or(0);
            if dm == 1 && peers.is_empty() {
                to_group(g, gid, uid, &json!({ "t": "ring", "group": gid, "channel": ch, "from": user_obj(g, uid) }));
            }
        }
        "voice_leave" => voice_leave(g, uid),
        "signal" => {
            let to = n("to");
            let mine = g.user_voice.get(&uid);
            if mine.is_some() && mine == g.user_voice.get(&to) {
                to_user(g, to, &json!({ "t": "signal", "from": uid, "data": v["data"] }));
            }
        }
        "sound" => {
            if let Some(&ch) = g.user_voice.get(&uid) {
                let x = json!({ "t": "sound", "from": uid, "id": clip(&s("id"), 32) });
                for u in g.voice.get(&ch).cloned().unwrap_or_default() {
                    to_user(g, u, &x);
                }
            }
        }
        "vflags" => {
            if let Some(&ch) = g.user_voice.get(&uid) {
                g.flags.insert(uid, json!({ "mute": v["mute"].as_bool().unwrap_or(false), "deaf": v["deaf"].as_bool().unwrap_or(false), "screen": v["screen"].as_bool().unwrap_or(false), "video": v["video"].as_bool().unwrap_or(false) }));
                voice_broadcast(g, ch);
            }
        }
        _ => {}
    }
}
