# 🎱 六合彩大數據分析 WebApp

基於 **3,457+ 期真實開獎數據（2002–2026）** 嘅六合彩分析儀表板 — 純 GitHub Pages 托管,零 backend、零 token、每小時自動更新。

**Live site:** https://wingmak1314.github.io/mark-six-analyzer/

## 功能（精簡 6 大分頁，零重複）

- 📊 **總覽**: 最新開獎、AI 7 字主打速覽、最近 5 期、49 號碼熱力圖
- 📅 **開獎**: 年份 / 月份 / 期號 / 日期搜尋，25 年全部開獎紀錄
- 📈 **統計**: 頻率冷熱（主號/特別號/最久未出/組合連號）、波色與單號走勢、派彩與金多寶 EV、歷年金多寶紀錄
- 🎯 **選號**: AI 大數據推薦（7 字主打 + 10/15 字複式 + 命中率回顧）+ 智能條件隨機選號器
- 🧮 **計算**: 複式注數、3/4/5 膽拖比較、覆蓋設計縮水輪三合一
- 🧾 **核對**: 輸入 6 個號碼 → 對比最新一期（含馬會官方 $10 一注四至七獎固定獎金）→ 自動計獎級
- ⏰ 下次開獎倒數 (二四六 21:30 香港時間) · 🌙 黑夜模式 · 📱 PWA 離線可用

## 架構 (GitHub-only)

```
react/src/            # React + TypeScript + Vite 源碼
  ├── lib/analyzer.ts # 分析引擎 (static mode, 前端直接計算)
  └── components/     # UI 元件
scripts/update_data.py# 數據抓取 (GitHub Actions 執行)
scripts/backfill_payouts.py # 派彩 backfill (禮貌增量, 可選)
history_full.json     # 全部開獎數據 (3457+ 期)
jdb.json              # 歷年金多寶開獎記錄 (154+ 期)
payouts.json          # 每期派彩數據 (頭獎/二獎每注 + 總投注額)
assets/ index.html sw.js ...  # CI build 產物 (自動生成, 唔好手改)
```

- **前端**: GitHub Actions (`build-frontend.yml`) 收到 `react/**` push 後自動跑 `lint` + `typecheck` + `vitest` + `build` → 產物複製到 repo root → GitHub Pages 上線,全程 `GITHUB_TOKEN`,唔使 PAT。
- **數據**: GitHub Actions (`update-data.yml`) 每小時正點自動更新 — 同時合併 lottery.hk 同 HKJC 官方 GraphQL API，自動同步最新開獎、金多寶 (`jdb.json`) 同派彩 (`payouts.json`)。
- **分析**: 全部喺瀏覽器做 (`analyzeStatic`),冇任何 API server,數據唔會離開用戶裝置。

### 一鍵更新數據（Windows，零 token）

雙擊 repo root 嘅 **`更新金多寶.bat`** → 由 HKJC 官方 API 拉最新開獎／金多寶／派彩，有新數據自動 `commit` + `push`，網站幾分鐘後更新。正常情況乜都唔使做（GitHub Actions 每小時自動更新一次），呢個 script 係想「即刻」見到新期數（例如開完金多寶當晚）先跑。

## 本地開發

```bash
cd react
npm install
npm run dev        # http://localhost:5173
npm run lint       # oxlint
npm run typecheck  # tsc --noEmit
npm test           # vitest run
npm run build      # 產出 dist/
```

改完 `react/**` → commit + push → CI 自動 build + deploy (約 2 分鐘)。

## 誠實聲明

六合彩每期獨立隨機,任何統計方法都唔會增加中獎機率(每注 1/13,983,816)。呢個 app 嘅統計係幫你了解歷史形態同組合結構,唔係預測工具。博彩有風險,切勿沉迷賭博。
