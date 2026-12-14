# 程式碼中文註解規範（Google Style）

本 repository 的註解內容與格式必須遵循 [Google Style Guides](https://google.github.io/styleguide/)，Go 以 [Google Go Style](https://google.github.io/styleguide/go/) 為準，TypeScript 以 [Google TypeScript Style Guide](https://google.github.io/styleguide/tsguide.html) 為準。若本節與語言專屬 Google Style 有格式衝突，以語言專屬規範為優先；「中文撰寫」與「具名宣告全覆蓋」是本 repository 額外且強制的規則。

## 必須註解的宣告

- 每個手寫的具名函數、方法、建構函數、結構、類別、介面及自訂型別，都必須在宣告正上方提供中文 documentation comment；不論是否對外匯出均適用。
- 修改既有但缺少上述註解的宣告時，必須在同一次變更中補齊中文註解，不得繼續擴大未註解程式碼。
- 匿名函數、短小 callback 與測試中的 inline closure 不強制逐一註解；但只要包含不直觀的業務規則、並行控制、資源清理或安全行為，仍必須提供中文 implementation comment。
- 自動產生的程式碼、vendor 與第三方原始碼依 Google Style 豁免，不得只為補註解而修改。

## Documentation comment 的內容

- 宣告註解描述呼叫者需要知道的 contract：做什麼、何時使用，以及非顯而易見的輸入、輸出、前置條件、錯誤模式與副作用；不逐步解說 implementation。
- 涉及授權、資料一致性、transaction、冪等、並行、資源生命週期或安全限制時，必須記錄會影響正確使用方式的契約。
- 類別、結構與介面註解必須說明它代表的概念、適用時機與重要限制，讓使用者不必閱讀 implementation 才能正確使用。
- 註解不得重述參數名稱、型別或一眼即可從程式碼看出的動作。若註解沒有提供額外資訊，應先改善命名或結構，再撰寫有價值的註解。
- 註解必須與程式碼同步更新；禁止保留過期行為、修改歷史、review 對話或已不成立的設計理由。

## Implementation comment 的內容

- 行內或區塊註解優先解釋「為什麼採用此作法」、必須維持的 invariant，以及看似可簡化但實際不可變更的原因。
- 複雜流程可在區塊前提供高層次步驟概觀，但不得逐行翻譯程式碼。
- 不得使用星號、等號或其他字元製作裝飾性註解框。
- 布林值或字面值參數在呼叫點語意不清時，優先改成具名型別或 options 結構；無法重構時才使用語言允許的 parameter-name comment。

## 語言格式

- Go：documentation comment 必須緊鄰宣告、使用完整句子、以被描述的識別字原名開頭並以正確標點結束，例如 `// CreateAlbum 建立私人相簿，並以冪等鍵避免重複建立。`；未匯出的具名宣告亦使用相同格式。
- TypeScript／JavaScript：供呼叫者閱讀的文件使用 `/** JSDoc */`；只解釋 implementation 的內容使用 `//`。多行 implementation comment 使用多個 `//`，不得使用 `/* ... */`。方法說明以動詞片語描述其行為，不重複 TypeScript 已表達的型別，也不強制加入沒有額外資訊的 `@param` 或 `@return`。
- 其他語言：採用該語言的 Google Style Guide；若 Google 未規範，沿用同檔案既有風格，並遵守本節的 contract、非重複資訊、完整句子與中文要求。
- 註解應像敘事文字一樣使用正確的中文標點、文法與完整句子。過長內容需依語意換行，以一般 code review 工具中不需水平捲動為原則。

## TODO

- 暫時方案或短期欠債只能使用大寫 `TODO`，並附上最有上下文的 issue、設計文件或負責人，以及可驗證的移除條件或後續動作。
- 優先格式為 `TODO: <issue 或文件> - <具體動作或移除條件>。`；不得只寫 `TODO: fix later`、`TODO: optimize` 等無法追蹤或驗收的文字。

# Frontend 專屬規範

`apps/frontend/` 的 Angular 元件、樣式、格式驗證、設定與圖示規範統一放在
[Frontend AGENTS.md](apps/frontend/AGENTS.md)，該範圍的工作必須同時遵循本文件與子目錄規範。

# Git 分支命名規範

為了讓團隊協作更順暢，分支名稱必須語意明確且風格一致。

## 命名結構

```text
<類型>/<標題>-<簡要描述>
```

- 全部使用小寫英文。
- 使用 dash（`-`）分隔詞語，避免駝峰式命名、空白與底線。
- `<標題>` 表示功能或主題模組名稱。
- `<簡要描述>` 表示此次改動的重點內容（動作或目的）。
- `feat/` 是 `feature/` 的合法簡寫；新分支優先使用完整的 `feature/`。

## 類型分類

| 類型 | 用途說明 | 範例 |
| --- | --- | --- |
| `feature`（或 `feat`） | 新功能或功能追加 | `feature/user-login-api` |
| `bugfix`（或 `fix`） | 錯誤修正 | `bugfix/cart-total-wrong` |
| `refactor`（或 `refac`） | 重構程式但不改變功能 | `refactor/auth-service-cleanup` |
| `docs` | 文件更新 | `docs/api-authentication-guide` |
| `test` | 新增或調整測試 | `test/user-service-integration-test` |
| `chore` | 建置流程、設定檔、套件等雜項 | `chore/update-eslint-rules` |
| `hotfix` | 針對主線的緊急修復 | `hotfix/login-page-blank-screen` |
| `change`（或 `chg`） | 使用者體驗優化或既有功能擴充 | `change/search-bar-debounce` |

## 命名要求
- 命名模式必須符合 `<TYPE>(@<AUTHOR>)?/<DESCRIIPTIION>`。`(@<AUTHOR>)`不一定需要。
- 避免無法辨識目的的名稱，例如 `branch1`、`test2`、`new-feature`、`bug-fix`。
- 使用具體名稱，例如 `feature/user-profile-avatar-upload`。
- 描述只能包含小寫英文字母、數字與單一 dash 分隔；不得使用連續 dash，且不得以 dash 開頭或結尾。

## 開發流程

1. 從 `main` 或 `develop` 切出新分支。
2. 使用符合本規範的分支名稱。
3. 開發完成後提交 Pull Request，並在標題與描述清楚說明改動內容。
4. PR 合併後刪除原分支。

## 範例

```text
feature/user-profile-avatar-upload
bugfix/login-button-disabled
refactor/order-module-separation
docs/setup-local-dev-guide
test/auth-service-unit-test
chore/bump-dependencies
enhance/image-loading-speed
```

需要調整命名邏輯時，必須先經團隊協議並更新本文件。

# Git commit 訊息規範

- 提交 Git commit 時，提交訊息的標題與內文必須使用正體中文。
- 套件名稱、程式識別字、檔案路徑及 Conventional Commits 的 type／scope 可保留原文，例如 `refactor(frontend): 移除停用依賴並替換確認視窗`。
- 本規範適用整個 repository；分支名稱仍遵循上述小寫英文命名規範。