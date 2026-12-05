# 六合彩回測研究室（Mark Six Reproducible Backtesting Lab）

基於 **3,457+ 期真實香港六合彩開獎紀錄（2002–2026）** 嘅可重現統計回測與數據分析平台 — 純 GitHub Pages 靜態託管、零後端伺服器、每小時自動同步馬會官方數據。

🌐 **Live Site:** https://wingmak1314.github.io/mark-six-analyzer/

---

## 核心功能（7 大清晰分頁，零重複、零誇大預測）

- **總覽**：最新開獎舞台（官方紅／藍／綠 3D 立體波色球）、可重現回測結論速覽、最近 5 期開獎、49 號碼互動熱力圖（支援冷熱／波色篩選及即時排名檢視）。
- **開獎**：年份／月份／期號／日期／包含號碼搜尋，查閱 2002 年至今全部開獎紀錄。
- **統計**：頻率冷熱（主號／特別號／最久未出／雙號三號連號）、波色與單號走勢、派彩走勢與金多寶 EV 臨界分析、歷年金多寶全紀錄。
- **回測**：凍結實驗規格（`v1.0.0`，見 [`mark-six-backtesting/SKILL.md`](mark-six-backtesting/SKILL.md)）：
  - 第一層：**精確超幾何分布基準**（主比較 $k=7$，探索 $k=10, 15$，比較 0–6 粒命中實測比例 vs 理論比例，附 95% 誤差區間）。
  - 第二層：**公平開獎全流程模擬分布圖（Null Distribution）** — 離線執行 $S=500$ 次公平開獎全流程搜尋與揀選，檢驗選號策略勝出有幾大機會純屬隨機波動。
  - 附 **1,176 組雙號最大偏差多重比較探索** 及 **逐期選號輸出／開獎評分分離審計表**。
- **自選**：
  - **手動自選號碼**：自由設定 `1–20` 個號碼、49 球官方波色互動鍵盤、隨機補齊剩餘、**一鍵複製分享連結**、**保存心水飛（最多 10 組）**。
  - **即時開獎核對**：任選最新或過往期數，逐粒亮圈顯示真實命中幾多粒主號＋特別號，並以馬會官方精確組合公式自動結算單式／複式各獎級中獎注數、固定獎金與真實頭／二獎派彩（支援 `$10` 全注／`$5` 半注）。
  - **條件選號**：支援自定每組 `6–15` 個字及單雙／大細／波色／排除近期條件隨機生成。
- **計算**：複式注數試算（6–16 字快捷掣）、3／4／5 膽拖方案比較、貪婪 Set Cover 覆蓋縮水輪。
- **核對**：官方 6 字單式核對（支援選擇過往期數、一鍵載入自選心水、接入馬會真實派彩數據）。

---

## 專案架構

```text
mark-six-backtesting/SKILL.md  # 凍結回測實驗規格與統計規範 (v1.0.0)
react/
  ├── scripts/run-backtest.ts  # 離線全流程公平模擬器 → 產出 public/backtest_report.json
  └── src/
      ├── lib/backtest.ts      # 純函式回測引擎 (generateCandidate / scorePrediction 分離)
      ├── lib/analyzer.ts      # 統計與單式／複式精確獎級核對引擎 (checkTicketAgainstDraw)
      └── components/          # React 19 + TypeScript 介面元件（分頁懶載入）
scripts/update_data.py         # 每小時自動同步 HKJC GraphQL API + lottery.hk
history_full.json              # 全部開獎紀錄 (3,457+ 期)
payouts.json                   # 每期頭獎／二獎／三獎派彩與總投注額
jdb.json                       # 歷年金多寶紀錄
```

## 本地開發與驗證

```bash
cd react
npm ci
npm run backtest   # 離線執行可重現回測與公平模擬
npm run dev        # 啟動本地開發伺服器
npm run lint       # oxlint (0 warnings / 0 errors)
npm run typecheck  # tsc --noEmit
npm test           # vitest run (含公平合成、注入偏差、防偷睇未來三類測試)
npm run build      # 產出分拆後嘅靜態資源至 react/dist/
```

## 統計與博彩風險聲明

香港六合彩每期攪珠獨立隨機，單注頭獎機率恆為 $1 / 13,983,816$。本站所有回測、圖表與選號工具只供統計驗證與結構參考，**絕不提高中獎機率亦不保證中獎**。博彩有風險，切勿沉迷賭博；未滿 18 歲人士不得參與博彩（平和基金熱線：1834 633）。
