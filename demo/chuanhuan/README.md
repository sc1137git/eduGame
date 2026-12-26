# 穿環！無人機足球

國小教室用的 3 對 3 網頁遊戲。老師電腦執行 Node.js 伺服器，學生用瀏覽器從同一個區網連進來，也能單機玩。操作以 Xbox／PS 手把為主，也支援鍵盤和觸控。

- 單機玩：開啟 `index.html`
- 教室連線：安裝 Node.js 後執行 `node app/server.mjs`，再開 `http://localhost:8080/host`

`index.html`、`app/game.html`、`app/server.mjs` 是建置後的檔案，檢查程式碼請看 `src/`。使用的開源元件授權在 `app/LICENSES.txt`。

## 檔案
- `src/sim.js`：飛行物理、碰撞、計分、犯規、罰球、比賽 AI、裁判警告（伺服器與瀏覽器共用）
- `src/train.js`：攻球門、守球門練習關卡
- `src/session.js`：單機與連線的資料來源，含先動再校正
- `src/server.mjs`：HTTP 與 WebSocket 伺服器、房間、老師控制
- `src/input.js`、`src/feedback.js`：手把／鍵盤／觸控、震動混合、音效
- `src/render.js`、`src/stadium.js`：three.js 畫面、裁判與選手人物
- `src/brief.js`：賽前說明動畫
- `src/main.js`、`src/index.html`：介面與主迴圈
- `test/`：不需要瀏覽器的自動測試

## 執行
```
npm install
node build.mjs
node test/sim.mjs
node test/train.mjs
node test/load.mjs
```

## 請優先檢查
1. 伺服器安全：惡意或格式錯誤的訊息能不能讓它當掉、冒用別人的座位，或取得老師權限。
2. 使用者輸入的名字有沒有 XSS 風險。
3. 規則邏輯：得分判定、全隊回中線、犯規與罰球、平手處理有沒有漏洞。
4. 連線：斷線重連、換座位、比賽中離開時的狀態錯誤。
5. 手把震動：在 Chrome、Edge、Firefox 的相容性，以及震動停不下來的情況。
6. 長時間執行的記憶體或資源洩漏，例如 three.js 的材質、幾何沒有釋放。

## 已知還沒驗證
- 真的 Xbox／PS 手把的震動手感（只用模擬手把測過）
- 在 Windows 上執行啟動檔與防火牆設定
- 兩台實體電腦透過區網連線

## 請這樣回報
依嚴重程度排列。每一項寫出檔名、函式、會發生什麼事、怎麼重現、建議怎麼改。分清楚「確定是錯誤」和「可能有風險」，不要整個重寫。
