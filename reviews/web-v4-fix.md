# Web v4 數字同步修正紀錄

基準：`e35b71f` 重跑後的 `results/summary.csv`。只修改 `docs/`、`README.md` 與本紀錄；未改 `results/`、`model/`、`scripts/`，也未 commit/push。

## README.md

- `README.md:25`：台中龜車速限 −20 的三組中位數範圍 `+14.5～+19.6` → `+13.8～+19.3` 秒。
- `README.md:26`：台中龜車速限 −10 的三組中位數範圍 `+8.1～+10.7` → `+9.0～+10.7` 秒。
- `README.md:27`：台中龜車速限 0 的三組中位數範圍 `+3.1～+4.7` → `+3.4～+5.9` 秒。
- `README.md:29`：「中壢與岡山有一兩格不嚴格遞減」 → 精確指明只有中壢次佳校準 1 的 80/85 km/h 兩檔不嚴格遞減，岡山三組中位數皆單調。
- `README.md:39`：B−A 很趕群台中三組範圍 `+18.6～+23.9` → `+18.2～+23.4` 秒。
- `README.md:43`：超車機率 0.38 時台中很趕群 `−1.6` → `−1.9` 秒；新增校準值下台中主設定 `+23.0` 秒，中壢 `−6.7` 秒不變。
- `README.md:49`：C−A 很趕群三站三組範圍改為由小到大排列；中壢 `−6.4～−7.0` → `−7.0～−6.4`，台中 `−3.5～−4.7` → `−5.8～−4.2`，岡山 `−2.2～−2.6` → `−2.6～−2.2` 秒。

## docs/story.html

- `docs/story.html:235`：發現卡「三倍／14 對 5 秒」 → 「主設定約 2.3 倍／13.8 對 5.9 秒」。
- `docs/story.html:236`：「幾乎沒差；9～14 秒」 → 台中主設定三群精確值 `−0.2 / +9.5 / +13.8` 秒。這同時完成 `v5-final-grok.md` 所列網站錯句與發布前第 2 項的剩餘部分。
- `docs/story.html:257`：龜車 90 主設定／三組範圍 `14.5 / 14.5～19.6` → `13.8 / 13.8～19.3` 秒。
- `docs/story.html:265-266`：龜車 110 主設定／三組範圍 `4.7 / 3.1～4.7` → `5.9 / 3.4～5.9` 秒；「三分之一左右」 → 「主設定約 2.3 倍」。
- `docs/story.html:271`：上一輪 `9125476` 已把「三站都嚴格單調」改為「最慢檔均高於速限檔，只有主設定五檔單調」，本輪未再改。
- `docs/story.html:317`：摘要龜車 90/110 `14.5 / 4.7` → `13.8 / 5.9` 秒。
- `docs/story.html:319`：C−A `−3.5，其他群 +0.5～+5` → `−4.2 / +4.8 / +1.1` 秒。
- `docs/story.html:325`：B−A 結論補上校準值下很趕群 `+23.0` 秒，左超機率 0.38 時 `−1.9` 秒；`+2.1` 與 `+51.9` 不變。
- `docs/story.html:326`：「三倍」 → 「主設定約 2.3 倍」，完成 `v5-final-codex.md` 第 5 節建議。
- `docs/story.html:327`：C−A `−3.5，其他群 +0.5～+5` → `−4.2 / +4.8 / +1.1` 秒。規則 C 兩種觸發條件已由 `9125476` 修正，本輪保留。

## docs/story-ui.js 與 docs/story.js

- `docs/story-ui.js:32`：動畫說明的 C−A 正式中位數 `−3.5` → `−4.2` 秒。
- `docs/story-ui.js:42`：刪除「幾乎沒差」，改為台中三群 `−0.2 / +9.5 / +13.8` 秒，並列三站很趕群 `+8.5 / +13.8 / +16.9` 與開速限群 `−1.2 / −0.2 / +3.8` 秒。這完成 Grok 發布前第 2 項與 Codex 第 5 節的共同建議。
- `docs/story-ui.js:51-53`：C−A 主設定／三組範圍 `−3.5 / −3.5～−4.7` → `−4.2 / −5.8～−4.2`；其他兩群 `+4.9 / +1.1` → `+4.8 / +1.1` 秒。
- `docs/story-ui.js:52`：規則 C 的當下車速／期望車速兩種觸發條件已由 `9125476` 修正，本輪未改其定義。
- `docs/story.js:119`：問題一正式 20 批群組中位數 `+14.5` → `+13.8` 秒。

## 網站資料與字型

- `docs/data/summary.csv:1-2728`：與新 `results/summary.csv` 同步，SHA-256 均為 `5A70722E0E4884F73C7C4C942D2CFFC2EBFE5CC0459AE9EB7A750B380D5BA1B8`；其中 202 列結果與舊版不同。
- `docs/data/summary.json:1`：依新 CSV 全部 2,727 筆紀錄重建，供兩頁動態表格與 SVG 使用。
- `docs/fonts/sans-400.woff2`：執行 `scripts/08_subset_fonts.py` 後 `155,284` → `154,768` bytes。
- `docs/fonts/sans-700.woff2`：執行 `scripts/08_subset_fonts.py` 後 `158,788` → `158,212` bytes。
- `docs/index.html`、`docs/worker.js`：沒有舊結果的硬編碼數字；`index.html` 會從新 `summary.json` 產生正式表格，因此無需改原碼。

## 檢查

- `node --check docs/sim.js docs/story-ui.js docs/story.js docs/worker.js`：全數通過。
- `python scripts/08_subset_fonts.py`：通過，643 個字元。
- `python scripts/04_check_js.py`：`OK`，Python/JavaScript 逐車結果一致。
- Chrome 無頭載入 `index.html`：動態表格顯示 `+13.8`、`+5.9`、`−4.2`，未發現 JavaScript 或資源載入錯誤。
- Chrome 無頭載入 `story.html`：三站 SVG 成功產生，台中五檔為 `13.8 / 11.8 / 9.0 / 6.2 / 5.9`，未發現 JavaScript 或資源載入錯誤。
- `git diff --check`：通過。
- 固定句在 `README.md:3`、`docs/index.html:118`、`docs/story.html:226` 保持原文，未改一字。
