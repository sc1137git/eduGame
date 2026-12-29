# 中正空運隊 · 操場第一單

在專案根目錄執行 `python3 -m http.server 3000`，用支援 WebGL 的瀏覽器開啟
`http://localhost:3000/demo/campus/`。離線單檔可用 `node tools/export-campus.cjs > Campus-Level1.html` 產生。
測試指令為 `node --test tests/*.cjs`。

接單看地圖，按 W 約半秒起飛，再按 ↑ 前進。距離剩約 2 公尺時放開雙桿，無人機會協助對準取餐台。
裝餐後按 F 將機頭轉向司令台，再向前飛。若改按 G 選警衛室，可爬高越過屋頂，抵達後按 S 降落。
對準功能只調整方向，玩家仍須自行選擇高度和避開障礙。按 V 在 H 定點目視與機頭第一人稱之間切換。按 B 暫時俯視，再按一次返回。Q 看地圖，R 回起點，H 看說明。

校園使用[中正國小 50 週年網站](https://sites.google.com/gm.ccps.ntpc.edu.tw/50th/3d校園)提供的 Three.js r128 場景。
model.js 保留原嵌入程式中的 CAMPUS 和 buildCampus，省略行走導覽及編輯介面。
level.js 負責任務與碰撞，play.js 負責輸入、介面、相機和場景。H、餐車、司令台交貨點與警衛室降落區是遊戲配置。
