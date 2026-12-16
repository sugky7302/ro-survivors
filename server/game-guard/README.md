# RO Survivors guard

Only the shared API site's game requests should reach this container. No admin key, game database password or JWT signing key is required.

1. Apply `server/game-security.sql` after the cloud protection and friends migrations. Verify with `tests/game-security.sql` in a disposable database. The private schema, invitation trigger and save trigger are game-specific. Existing RLS, lease and revision checks remain in effect.
2. Provision a managed Turnstile widget for the HTTPS hosts listed in `guard.mjs`. Set the public `turnstileSiteKey` in the game configuration. Keep `TURNSTILE_SECRET` in a mode 0600 `turnstile.env` on the server, outside the checkout. Keep the shared Auth CAPTCHA and password settings unchanged.
3. Set `GAME_KEY` to the game's public key and run `docker compose -p ro-game-guard up -d` here. The listener has no published port. Caddy must overwrite the client IP header using a trusted address. Adapt the upstream name and network if needed.
4. Publish the matching game client before enabling the routes. Insert `routes.caddy` inside the Supabase API host before the fallback, replacing `__RO_PUBLISHABLE_KEY__` with that public key. Validate the full configuration before reloading. Keep unrelated clients on a different key. OPTIONS, WebSockets and unrelated requests keep their existing routes. To roll back, remove that block and reload Caddy before stopping the guard. If needed, disable only `ro_asset_check` and `ro_new_invite` on the two game tables. Keep saves and backups intact.

## Behaviour and limits

* The game enforces at least eight Unicode code points and at most 72 UTF-8 bytes for passwords. Existing users with shorter passwords can use recovery. The shared identity service still accepts the other app's own account flows. A public key selects routing and never proves ownership. Supabase verifies sessions, permissions and ownership.
* Signup, resend and recovery or password-change email require a single-use proof for the expected action and host. The browser loads the widget only on demand. For local development use an isolated test backend and widget, never a production secret.
* Limits use bounded in-memory windows by IP network and hashed email or bearer token. A restart clears the windows. The database separately limits invitations per player. It only charges a new invitation, not a refresh or duplicate. The save path checks headers before Kong receives the original body.
* The save trigger checks character and item limits, known gear and card IDs, duplicates, current run drops and cumulative increases. Positive gains consume per-player budgets using server time. A first upload and an explicit whole-save replacement use the same absolute caps. The client pauses automatic overwrites when a local file, code or local history entry is loaded over existing cloud progress. After preview and confirmation it calls `ro_cloud_replace`, which checks the active lease and expected revision and archives the old save atomically. The ordinary commit RPC retains its gain limits even with `p_manual=true`. A player can invoke the replacement RPC on their own save, so confirmation prevents mistakes but cannot prove the provenance of imported rewards. Exact prior server snapshots remain recoverable. The numbers are initial tuning values. Review them for long offline sessions, new loot, promotions and events. Update the SQL registry with game content and run the catalog test before release.
* Client-simulated battles and offline imports cannot prove the source of each reward. These checks reduce invalid changes and large jumps. Do not use client currency as the authority for trading or real-money purchases. A rejected write leaves both saves intact. No background worker scans the database.

## 存檔拒絕紀錄

在 `game-security.sql` 之後執行 [save-rejections.sql](../save-rejections.sql)。若重新套用遊戲驗證函式，請再次套用這個遷移。遷移會把原先執行存檔寫入的函式移到非公開的 `ro_guard`，遊戲仍呼叫同名的公開函式。管理員可在資料庫主機執行 [list-save-rejections.sh](list-save-rejections.sh)。

```sh
./list-save-rejections.sh
./list-save-rejections.sh player_id
```

- 查詢依台北時間顯示最近 50 筆，可指定玩家 ID 或帳號 UUID。每個帳號保留最近 100 筆，帳號刪除時一併清除。玩家尚未設定 ID 時，以帳號 UUID 識別。
- 只記錄遊戲存檔 API 的 `PT422`，包括首次備份、自動同步、手動備份、整份覆蓋與歷史還原。沒有有效遊玩權限、版本衝突及成功的寫入不列入。紀錄自啟用後開始，沒有回溯資料。
- `reason` 是原始驗證錯誤。`equipment` 最多列出 10 件可定位的異常裝備，包含來源、從 1 開始的位置、可辨識的裝備 UID、物品 ID 和異常欄位。若同一 UID 改變物品，另列原本的物品 ID。數值異常時可見對應數值或超限的欄位長度。只涉及整體數量、角色等級等問題時，裝備欄可為空。驗證失敗本身不能證明玩家作弊。
- 紀錄不含整份存檔、Email 或認證資料，沒有提供遊戲端查詢 API。只有受信任的資料庫管理員可用唯讀查詢查看。PostgREST 的 POST 呼叫會先回滾失敗的存檔寫入，再保存紀錄並回傳原本的 HTTP 422 錯誤。直接以 SQL 呼叫仍拋出原本的例外。
- 在獨立測試資料庫執行 [save-rejections.sql 測試](../../tests/save-rejections.sql) 和 [game-security.sql 測試](../../tests/game-security.sql)。測試會建立暫時玩家，請勿在正式站執行。
