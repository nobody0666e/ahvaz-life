# AHVAZ LIFE Pocket Server

A small, dependency-free Node.js backend intended for local development and private-network testing. It can run on an Android phone with Termux and store player saves on that phone.

## Requirements

- Node.js 20 or newer
- A trusted private Wi-Fi network for initial testing

## Run on Android with Termux

Install Node.js in Termux:

```bash
pkg update && pkg upgrade -y
pkg install nodejs-lts git -y
```

Clone the game repository (or update an existing checkout):

```bash
git clone https://github.com/nobody0666e/ahvaz-life.git
cd ahvaz-life/server
```

Create a private API token and start the server:

```bash
export AHVAZ_SERVER_TOKEN="$(node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))")"
npm start
```

Keep the token private. It grants access to read and write player saves.

The server listens on port 8787. Find the phone's Wi-Fi IP address with:

```bash
ip -4 addr show wlan0
```

From another device on the same Wi-Fi, test:

```bash
curl http://PHONE_LAN_IP:8787/health
```

Authenticated server information:

```bash
curl -H "x-gokyo-token: YOUR_TOKEN" http://PHONE_LAN_IP:8787/api/server-info
```

## API

- `GET /health` — public health check; contains no private data.
- `GET /api/server-info` — authenticated server capabilities.
- `GET /api/saves/:playerId` — read a player's save.
- `PUT /api/saves/:playerId` — create or replace a player's save.

Example save request:

```bash
curl -X PUT "http://PHONE_LAN_IP:8787/api/saves/demo-player" \
  -H "content-type: application/json" \
  -H "x-gokyo-token: YOUR_TOKEN" \
  --data '{"save":{"cash":100,"position":{"x":0,"y":0,"z":0}}}'
```

Save files are stored under `server/data/saves` by default. Set `AHVAZ_DATA_DIR` to move them elsewhere.

## Important limitations

- This is an initial backend foundation, not multiplayer synchronization.
- It does not yet authenticate individual player accounts. The server token is a development/admin credential.
- Save data is stored as local JSON files, not encrypted database records.
- Do not expose this server directly to the public internet. Public deployment needs HTTPS, per-user authentication, rate limiting, backups, and stronger operational controls.
- Android may stop background processes. Disable battery optimization for Termux during testing and keep the phone powered. A phone is suitable for development and small private tests, not guaranteed 24/7 hosting.
- The game client is not connected to this API yet; that integration is a separate step after testing the server.
