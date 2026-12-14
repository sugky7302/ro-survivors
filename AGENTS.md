# 程式碼中文註解規範（Google Style）

註解遵循 [Google Style Guides](https://google.github.io/styleguide/)。格式衝突時，以語言專屬規範為準，包括 [Go](https://google.github.io/styleguide/go/) 與 [TypeScript](https://google.github.io/styleguide/tsguide.html)。本專案另強制使用中文，涵蓋所有手寫具名宣告。

## 必須註解的宣告

- 每個手寫的具名函數、方法、建構函數、結構、類別、介面及自訂型別，都必須在宣告正上方提供中文 documentation comment；不論是否對外匯出均適用。
- 修改既有但缺少上述註解的宣告時，必須在同一次變更中補齊中文註解，不得繼續擴大未註解程式碼。
- 匿名函數、短小 callback 與測試中的 inline closure 不強制逐一註解；但只要包含不直觀的業務規則、並行控制、資源清理或安全行為，仍必須提供中文 implementation comment。
- 自動產生的程式碼、vendor 與第三方原始碼依 Google Style 豁免，不得只為補註解而修改。

## Documentation comment 的內容

- 宣告註解描述呼叫者需要知道的 contract：做什麼、何時使用，以及非顯而易見的輸入、輸出、前置條件、錯誤模式與副作用。不逐步解說實作。類別、結構與介面須說明概念、適用時機與重要限制，讓使用者無須閱讀實作即可正確使用。
- 涉及授權、資料一致性、transaction、冪等、並行、資源生命週期或安全限制時，必須記錄會影響正確使用方式的契約。
- 註解不得重述參數名稱、型別或一眼即可從程式碼看出的動作。若註解沒有提供額外資訊，應先改善命名或結構，再撰寫有價值的註解。
- 註解必須與程式碼同步更新；禁止保留過期行為、修改歷史、review 對話或已不成立的設計理由。

## Implementation comment 的內容

- 說明採用此作法的理由、必須維持的不變條件及不可簡化的原因。複雜流程可先概述，但不得逐行翻譯程式碼。
- 不得使用星號、等號或其他字元製作裝飾性註解框。
- 布林值或字面值參數在呼叫點語意不清時，優先改成具名型別或 options 結構；無法重構時才使用語言允許的 parameter-name comment。

## 語言格式

- Go：documentation comment 必須緊鄰宣告、使用完整句子、以被描述的識別字原名開頭並以正確標點結束，例如 `// CreateAlbum 建立私人相簿，並以冪等鍵避免重複建立。`；未匯出的具名宣告亦使用相同格式。
- TypeScript／JavaScript：供呼叫者閱讀的文件使用 `/** JSDoc */`；只解釋 implementation 的內容使用 `//`。多行 implementation comment 使用多個 `//`，不得使用 `/* ... */`。方法說明以動詞片語描述其行為，不重複 TypeScript 已表達的型別，也不強制加入沒有額外資訊的 `@param` 或 `@return`。
- 其他語言：採用該語言的 Google Style Guide；若 Google 未規範，沿用同檔案既有風格，並遵守本節的 contract、非重複資訊、完整句子與中文要求。
- 使用文法與標點正確的完整中文句子。依語意換行，避免審查時水平捲動。

## TODO

暫時方案或短期欠債須使用大寫 `TODO`。附上最相關的 issue、設計文件或負責人，並寫明可驗證的移除條件或後續動作。優先格式為 `TODO: <issue 或文件> - <具體動作或移除條件>。`。

# Angular 子專案規範

修改 `ro-survivors-ng/` 時，同時遵循本文件與[子專案規則](ro-survivors-ng/AGENTS.md)。

# Git 分支命名規範

格式為 `<TYPE>(@<AUTHOR>)?/<主題>-<簡要描述>`。作者可省略。用具體的模組名稱與動作或目的，例如 `feature/user-profile-avatar-upload`。

- 分支名稱用小寫英文。主題與描述只用小寫英文字母、數字及單一連字號。不得以連字號開頭或結尾。
- 新功能優先使用 `feature/`，也可用 `feat/`。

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

## 開發流程

1. 新建分支時，從 `main` 或 `develop` 切出。
2. 開發完成後，由獲授權的整合者提交 Pull Request。標題與描述須清楚說明改動。
3. PR 合併後，由獲授權的整合者確認合併狀態與原分支身分，再刪除原分支。

需要調整命名邏輯時，必須先經團隊協議並更新本文件。

# Git commit 訊息規範

全庫的提交標題與內文均須使用正體中文。套件名稱、識別字、檔案路徑及 Conventional Commits 的 type／scope 可保留原文，例如 `refactor(frontend): 移除停用依賴並替換確認視窗`。分支名稱仍依上述英文規範。
