# 主專案發布與下游同步

## 主專案：自動檢查、手動發布

主專案的 Push／PR 只檢查，不部署或推進 `published`。維護者在 **Actions → Deploy RO Survivors to GitHub Pages → Run workflow** 選預設分支，才允許發布。

流程會比較實際遊戲發布檔案與上一次成功 Pages 部署。新的遊戲內容須先通過檢查並成功上線，才推進 `published`；失敗或取消的部署不會推進正式版本。相同遊戲內容不重發 Pages 或 Bot 公告，但手動發布可更新已在線上之遊戲所配套的 CI／文件。

`skip_full_tests` 只省略完整遊戲測試，仍須通過輕量檢查與內容確認。正式版本只允許快速前進；推送與手動執行共用佇列。

## 下游：照常 Fork main，Auto Sync 管理 published

使用者保留 `main` 作預設分支。新版 Auto Sync 只抓上游 `published`，自行建立／快速前進更新自己儲存庫的 `published`；不切換 checkout，也不推送或覆寫 `main`，所以 main 的客製提交不會阻擋正式版同步。

同步有更新時，自動執行 `published` 上的 Pages workflow。下游只有 `published` 可以部署，main 的 Push／手動執行只檢查。內容比較會辨識舊的 main 部署紀錄，避免同一份遊戲因為改分支而重發。

從預設分支手動重跑 Auto Sync，也會補跑 Pages 檢查，讓先前部署失敗的使用者用同一個按鈕重試；內容未變時仍不部署。排程沒有新版本時則略過後續流程。

找不到上游正式版本時會略過，不會改抓 main。自己的 published 若已分岔或超前上游，流程停止並保留原分支，不強制覆寫。

排程從預設分支執行；從非預設分支手動執行是驗證模式，只管理 `codex/published-validation`，並自動跑 Pages 檢查，不部署正式網站。

## 首次設定與舊 fork

新 fork 保留 **Copy the main branch only**，不改預設分支。設定 Pages 為 GitHub Actions 後，啟用並執行一次 Auto Sync 即可建立正式版分支與啟動部署。舊 fork 需更新新版 workflow 一次；一般情況使用 **Sync fork → Update branch**。有客製衝突時先整合工作流程，不丟棄自己的修改。

GitHub Pages 的 github-pages 環境若只允許 main，需由儲存庫管理員一次加入 published 的部署許可，保留其他審核／保護規則。這不需要修改預設分支；內建 GITHUB_TOKEN 沒有 Administration 權限，不能替其他人的 fork 修改這個管理設定。

## 部署與同步問題排除

### 首次部署沒有啟動

確認自己的 fork 已啟用 Actions，並在 **Actions → Auto Sync → Run workflow** 從預設分支 `main` 執行。從其他分支執行是驗證模式，不會部署正式網站。

GitHub 預設停用新 fork 的排程工作流程，因此第一次需要手動啟用 Auto Sync；啟用後每六小時會自動檢查，排程可能延遲。[GitHub 工作流程啟用說明](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows)

### 部署分支不允許發布

在自己的 fork 到 **Settings → Environments → github-pages**，檢查 **Deployment branches and tags**。若只允許 `main`，加入允許部署的分支 `published`，並保留其他審核與保護規則。若沒有分支限制，無需調整。

這項設定需要儲存庫管理員操作；workflow 的內建權杖無權代為更改。完成後，再執行一次 **Auto Sync → Run workflow**，保留 `main` 即可重試。

### 部署顯示 Skipped 或失敗後要重試

若日誌寫出遊戲內容未變，表示網站已是相同內容，不需要重新部署。若先前部署失敗，修正原因後從預設分支重跑 Auto Sync，會補跑 Pages 檢查與必要的部署。

需要直接手動執行下游的 **Deploy RO Survivors to GitHub Pages** 時，分支選 `published`；在下游選 `main` 只會檢查。主專案的手動發布仍選 `main`。

### 停止自動同步

到 **Actions → Auto Sync → ⋯ → Disable workflow**。已啟動的流程需另行取消。

## 維護正式版的同步工具

若 main 已包含未發布遊戲，可把純 CI／文件更新先合併到 published，再合回 main。對 published 的維護 PR 會比對目前已上線遊戲，遊戲內容不一致就失敗；這不是提早發布開發版的入口。維護分支須合回 main，讓下次手動發布能快速前進，避免分支分岔。
