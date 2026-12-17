# Hatch sync setup (one time, about 5 minutes, free)

Each player's phone remembers which eggs it hatched. Hatch sync shares that, so you each see exactly what the other has hatched. It uses a free Firebase Realtime Database. No card is needed, and the site talks to it directly.

Until it's set up, the other player's eggs always stay hidden, so nothing gets spoiled.

## Steps

1. Go to https://console.firebase.google.com and sign in with a Google account.
2. Click **Create a project**.
   - Name it `brawlpets` (any name works).
   - You can turn **Google Analytics off**.
3. In the left menu, open **Build → Realtime Database**, then click **Create Database**.
   - Pick any location.
   - Choose **Start in locked mode**.
4. Open the **Rules** tab and replace everything with the contents of `firebase-rules.json` (in this folder). Then click **Publish**.
5. Go back to the **Data** tab.
   - Copy the database address shown at the top. It looks like `https://brawlpets-xxxx-default-rtdb.firebaseio.com`.
6. Open `docs/config.json` and paste that address into `"sync": { "url": "" }`, between the quotes.
7. Commit and push in GitHub Desktop.

## Turning on trading (one time)

Trading uses the same database. It needs the newer rules in `firebase-rules.json`, which add a `trades` section:

1. Open https://console.firebase.google.com, choose the **brawlpets** project, then **Build → Realtime Database → Rules**.
2. Replace everything with the current contents of `firebase-rules.json`, then click **Publish**.

Until then, the Trades screen says trading isn't switched on yet.

## Turning on fusing (one time)

Fusing uses the same database. It needs the newer rules in `firebase-rules.json`, which add a `fusions` section:

1. Open https://console.firebase.google.com, choose the **brawlpets** project, then **Build → Realtime Database → Rules**.
2. Replace everything with the current contents of `firebase-rules.json`, then click **Publish**.

Until then, pressing Fuse says fusing isn't switched on yet, and nothing changes.

## What the rules allow

- Anyone can read which eggs were hatched, and when. The pets themselves are already public in `docs/state/game.json`.
- A hatch can be written only once, only for our two player tags, and only as a short timestamp.
- A trade offer can be created between our two tags only. After that, it can only be answered once, as accepted, declined or cancelled, and it can never be edited or deleted.
- Anyone can read the trades, which only list pet ids.
- A fusion can be written once, only for our two player tags, and only as two pet ids and a time. It can never be edited or deleted.
- Nothing else in the database can be read or written.
- No passwords or keys are involved. The database address isn't a secret.

## Checking it

Open `https://<your database address>/hatched.json` in a browser. It shows `null` until someone hatches, then something like:

```json
{"QUJL8CLUC": {"b1-1": "2026-12-05T07:00:00.000Z"}}
```

## Pet Valley

Each player has a private pairing link. Open it first in the browser with the original town. The first successful upload becomes the cloud save. Older local saves stay in browser storage as backups. Open the same private link once per additional browser. If no cloud town exists, start a new one only if there is no local town to migrate.

Use Visit to open the other player's latest save. Both profiles can read both towns. Each pairing link grants write access to one profile. Treat it like a password. For a shared device, use Visit → Disconnect this town and remove any copies of the link from that device.

Firebase stores the private token mapping under `valleyKeys` and the shared random read key under `valleyReader`. Provision these with admin access only. Keep keys out of Git and site assets. The site sends a single multi-path PATCH for the owner proof, current save and an immutable history entry. The rules require a fresh proof and consecutive revision. The wallet transaction ID is saved before settlement, so another device can resume it. The public Siege ledger remains separate from private town storage.
