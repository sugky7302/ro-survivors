# 城堡精銳戰過場

來源是原作 `ro-survivors-frontend-2026-12-02/build/main-B5fPZH1M.js`。偏移從檔案開頭起算，以 `bytes.find` 定位。表內時間是所有固定等待的累計。對話等玩家確認，會延長實際時間。座標使用原作格子單位，角色落點會經 `walkable` 修正。

## 演員與進場

- `@501660` 設定城堡門口、玩家與頭目的位置。左右門口在 (59.5, 72.5) 與 (80.5, 72.5)。`I8.highOrc` 於 `@517979` 開始，清除場上怪物，等待 600 ms，再把玩家放到 (70, 40)。Lain 與 Haru 分別在玩家左、右 2.4 格，並往北 1 格。
- High Orc 從 (69.5, 90) 以速度 160 走到 (60.5, 78.5)，以 140 走到左門口，再以 130 走到 (69, 46.5)。對話後，它以 200 走到 (68.8, 43.8)。攻擊姿勢後等 300 ms。播放 `ef_magnumbreak`、受擊閃光與 350 ms、幅度 6 的震動（`@518854`）。Lain 與 Haru 坐下。再等 500 ms 後回到對話。
- `@519300` 將 6 名敵人放在以玩家為基準的半環上。令 `c` 為 0 至 5，角度是 `π × (1.15 + 0.7 × c / 5)`。落點是玩家位置加上 `(5.5 × cos(角度), −4.5 × sin(角度))`。敵人從左右門口交替進場，起點 X 有 ±1 格擾動。偶數是 Orc Warrior，奇數是 Orc Lady。待全員以速度 190 抵達後等 500 ms，依 140 ms 間距播放表情。High Orc 發令後全員攻擊，等 700 ms 後回到待機。
- `@520059`在兩門口往北 2 格開門，持續 1600 ms，播放 `ef_portal`（音量 0.7，限制 2）。4 名精銳由對應門口的側方 1 格進場，以速度 300 移向站位。門口到站位的移動與對話並行。
- `@504582` 登記精銳。Sir Aldric 是 Paladin，站在 High Orc 左 2.4 格、南 1.8 格（約 66.4, 45.6）。Selene 是 Professor，站玩家左 5.5 格、南 6.5 格（64.5, 46.5）。Padre Matthias 是 High Priest，站玩家右 2.5 格、南 1.5 格（72.5, 41.5）。Nadia 是 Sniper，站玩家右 6 格、南 7 格（76, 47）。進場依序切換 Paladin、Haru、Lain、Professor 的對話。最後再等 600 ms，精銳面向 High Orc，獸人面向 Professor。
- `@502524` 設定精銳進場鏡頭。戰鬥另用 `fightLeft`、`fightRight`、`duelSide`、`finale` 等固定鏡頭。對話可切到角色肩後視角。固定鏡頭的原作格子值如下。角度由 `L8` 乘以 1.45。高度沿用 `qt` 的參數。

| 鏡頭 | 取景位置 (X, Y, 高度) | 目標 (X, Y) | 原始視角 |
|---|---|---|---:|
| `eliteIn` | (70, 30, 13) | (70, 62) | 42° |
| `fightLeft` | (54, 58, 7) | (66, 45) | 40° |
| `fightRight` | (86, 58, 7) | (74, 45) | 40° |
| `duelSide` | (58, 47, 4.4) | (68, 46) | 36° |
| `finale` | (86, 66, 10) | (69, 46) | 40° |

## 交戰時序

下表從 `I8.eliteFight @522759` 起算。第一次 Sniper 對話結束後才開始第一擊。

| 累計時間 | 演員與位置 | 特效、音效與後續等待 |
|---:|---|---|
| 0、160、320 ms | Sniper 向玩家左側的獸人射三輪箭 | 每輪各敵出現 `tex_pok2` 箭擊與 `Qh` 受擊。播放 `hit_arrow`（0.6，限制 3）。每輪等 160 ms。 |
| 480 ms | Sniper 轉向左側敵人的中心 | 從 Sniper 射向中心方向的 2.2 倍距離。箭束走 450 ms。播放 `hit_arrow`（0.8，限制 2）。等 250 ms。 |
| 730 ms | 左側獸人 | 播放 `Qh`，轉入倒地姿勢。等 500 ms。 |
| 1230 ms | Professor 面向右側第一名獸人，準備施法 | `hj` 詠唱效果跟隨 Professor。播放 `ef_beginspell`（0.6）。等 700 ms。 |
| 1930 至 4010 ms | Professor 攻擊右側獸人的中心 | 播放 `magician_thunderstorm`（0.8）。共 14 次 `str_lightning`，間隔 160 ms，落點距中心最多 3.5 格。每擊播放 `ef_lightbolt`（0.25，限制 2）。每三擊令右側全部獸人進入受擊姿勢。 |
| 4170 ms | 右側獸人倒地 | 等 400 ms。 |
| 4570 ms | High Priest 面向玩家 | 播放 `heal`（0.6）與 `gk` 治療效果，呼叫 `healPlayer(maxHp)`。等 500 ms。 |
| 5070 ms | High Priest 對玩家施放 Angelus，隨後對話 | 播放 `ef_angelus`（0.5），`str_angelus` 跟隨玩家。確認後切到決鬥側面。Paladin 與 High Orc 面對彼此。Paladin 播放 `ef_endure`（0.5）與跟隨自身的 `str_guardstance`，等 600 ms。 |
| 5670 ms | Paladin 向 High Orc 擊盾 | 播放 `ef_shieldpress`（0.6）、自身至頭目方向的 `mj`、頭目位置的 `bk` 與頭目受擊。等 500 ms。 |
| 6170、6290 ms | Paladin 對 High Orc 連砍兩次 | 每次播放 `hit_sword`（0.7，限制 2）、`str_cross`、`Qh` 與受擊。每次等 120 ms，接著等 300 ms。 |
| 6710 ms | High Orc 開始反擊 | 攻擊姿勢後等 250 ms。 |
| 6960 ms | Paladin 受反擊 | 播放 `ef_shieldpress`（0.7），`bk` 位於 Paladin 的 Y 減 30 單位。震動 250 ms、幅度 4（`@525147`）。等 400 ms。 |
| 7360 ms | High Orc 待機。Paladin 發令，確認後切換合擊鏡頭 | Sniper、Professor、High Priest 面向 High Orc。Sniper 播放 `hit_arrow`（0.8，限制 2）與飛行 300 ms 的箭束。等 300 ms。 |
| 7660、7860、8060、8260、8460 ms | Professor 對 High Orc 施放五顆隕石 | 第一次先播 `Qh` 與受擊，再播放 `meteor`（0.7）。`str_meteor1` 至 `str_meteor4` 取樣，落點在頭目中心 ±1.25 格。第 1、3、5 顆令頭目受擊。每顆等 200 ms。 |
| 8660、8960、9260 ms | High Priest 對 High Orc 施放 Magnus | 開始時播放 `magnus`（0.7）。共三次 `str_cross`、頭目受擊，每次等 300 ms。 |
| 9560 ms | Paladin 施放 Signum | 播放 `ef_signum`（0.8），以 Paladin 為中心播放半徑 4 格的 `Kn` 和 `str_cross`。震動 500 ms、幅度 8（`@525902`）。等 400 ms。 |
| 9960 ms | High Orc 倒地 | 設為死亡（`@525936`），播放素材第一個死亡音效 `ork_warrior_die1`（0.8）。再等 1300 ms。 |
| 11260 ms | 接國王對話與結尾 | `I8.ending` 記錄 `high_orc` 已擊敗（`@526193`）。 |

受擊姿勢的共用流程在約 300 ms 後回到待機。已倒地的演員維持倒地姿勢。

## 實戰銜接決策

t24 選定選項 3。High Orc 在合擊後仍站立，接續玩家實戰。此銜接讓倒地與玩家擊敗發生於同一時點，並沿用原作已有的動作。

1. 城堡的既有對話結束後，開始精銳戰。場景使用城堡內庭的演出位置、獨立演員與鏡頭。對話期間暫停計時。
2. 交戰開始後 6960 ms 播放首段震動。9560 ms 播放 Signum 與末段震動。9960 ms 回到既有 High Orc 實戰入口。實戰沿用玩家原本的位置與頭目的完整生命值。
3. 玩家擊敗 High Orc 時，沿用實戰擊殺登記，在擊殺位置播放倒地與 `ork_warrior_die1`（音量 0.8）。播放 1300 ms 後，接回既有城堡結尾。

過場以動畫呈現 High Priest 的治療與護衛倒地。戰鬥模擬器在交戰演出期間暫停。生命值、擊殺登記及勝負沿用現有實戰規則。
