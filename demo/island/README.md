# 無人機足球｜海島訓練場

從 eduGame 首頁點選「海島無人機足球」，或直接開啟 [Drone_Soccer.html](../Drone_Soccer.html)。遊戲使用 Three.js r128 和 WebGL，可直接放在靜態網站。上傳時請保留 `demo/island` 的相對位置。

## 飛行練習

- **計時挑戰**有三分鐘。預設從 1.2 公尺懸停開始，按住 ↑ 穿過紅白球門得一分。按 ↓ 退回黃旗中線後可再次得分。可在設定中開啟兩架守門員。
- **自由飛行**不限時、不計分。可以離開球場，飛越海灘、棕櫚林、帆船和燈塔。接近地形會自動爬升，最高 12 公尺。
- **手動裝機**可在主選單的飛行設定開啟。裝上螺旋槳與電池後選擇模式，再推左搖桿或按 W 起飛。

| 操作 | 鍵盤 | 觸控 |
| --- | --- | --- |
| 升降、轉向 | W / S、A / D | 左搖桿 |
| 前後、左右平移 | ↑ / ↓、← / → | 右搖桿或體感 |
| 切換跟隨與定點視角 | V | 相機按鈕 |
| 跟隨視角縮放 | 滑鼠滾輪 | 在場景上雙指縮放 |
| 返回起點，保留時間與得分 | R | 儀表板回轉箭頭 |
| 暫停或繼續 | Esc 或 P | 暫停按鈕 |

體感控制需要支援方向感測器的裝置，部分瀏覽器要求 HTTPS 和授權。開啟後，在關閉設定選單時保持舒適握姿以校正。改用雙搖桿不需要感測器。

## 離線版及測試

在專案根目錄執行以下指令即可用 Node.js 產生內含樣式、程式和授權的單一 HTML。離線版不載入網站的 Google 代碼。測試與匯出都不需要安裝 npm 套件。

```sh
node tools/export-drone-soccer.cjs > Drone-Soccer-Island.html
node --test tests/drone-soccer.test.cjs
```

## 場景維護

- `flight.js` 負責飛行、過環判定、守門和倒數。`game.js` 處理選單、輸入與儀表。`scene.js` 控制相機和繪圖品質。
- `geometry.js`、`land.js` 和 `equipment.js` 建立島嶼、機身及球場。`water.js` 用解析波形、深度著色、菲涅耳反射及岸邊泡沫繪製海面。海床與沙灘共用高度資料，浮標使用相同的波形。
- 預設自動調整畫質。流暢模式會略過平面鏡射並減少細波，保留相同的飛行及計分規則。
- [固定時間的場景](../Drone_Soccer.html?inspect=final&t=2.4&seed=317&clean) 可重複取景。把 `inspect` 改成 `normals`、`height`、`depth`、`fresnel`、`reflection`、`transmission`、`foam` 或 `glint` 可分別檢視水面。也支援 `clay`、`albedo`、`direct`。移除 `clean` 可顯示介面，移除 `t` 可恢復動畫。

開發與驗證採用 [Three.js Awesome Graphics Agent Skills](https://github.com/scottstts/Threejs-Awesome-Graphics-Agent-Skills) 0.14.1 的程序幾何、地形、植被、水面光學、光影、相機和視覺檢查方法。場景以程式即時產生。套件內的示範及素材沒有隨遊戲散布。Three.js 0.128.0 的 [MIT 授權](vendor/three.LICENSE.txt) 隨本地副本保留。
