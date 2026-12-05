#!/usr/bin/env python3
"""
GitHub Actions 每小時數據更新 — 合併 HKJC 官方 GraphQL API 與 lottery.hk
=============================================================================
- 單次 HKJC GraphQL 請求 (lastNDraw=58) 同時更新 history_full.json / payouts.json / jdb.json
- 嚴格驗證每期 6 主號 + 1 特別號 = 7 個不重複 1..49 整數（主號升序排列）
- 本地與 GitHub Actions 共用相對路徑，唔再依賴寫死目錄
- 只喺數據有實際變更時先寫入檔案（冪等）
"""
import gzip
import json
import os
import re
import socket
import struct
import sys
import time
import urllib.request
from datetime import datetime, timezone, timedelta

if os.environ.get("GITHUB_WORKSPACE"):
    REPO = os.environ["GITHUB_WORKSPACE"]
    if REPO.startswith("/c/"):
        REPO = REPO.replace("/c/", "C:/", 1)
else:
    REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

CACHE = os.path.join(REPO, "history_full.json")
JDB = os.path.join(REPO, "jdb.json")
PAYOUTS = os.path.join(REPO, "payouts.json")

UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"}

HKJC_QUERY = """fragment lotteryDrawsFragment on LotteryDraw {
  id year no openDate closeDate drawDate status snowballCode snowballName_en snowballName_ch
  lotteryPool { sell status totalInvestment jackpot unitBet estimatedPrize derivedFirstPrizeDiv lotteryPrizes { type winningUnit dividend } }
  drawResult { drawnNo xDrawnNo }
}
query marksixResult($lastNDraw: Int, $startDate: String, $endDate: String, $drawType: LotteryDrawType) {
  lotteryDraws(lastNDraw: $lastNDraw, startDate: $startDate, endDate: $endDate, drawType: $drawType) {
    ...lotteryDrawsFragment
  }
}"""


def is_valid_balls(main, sp):
    if not isinstance(main, list) or len(main) != 6 or not isinstance(sp, int):
        return False
    all_nums = main + [sp]
    return len(set(all_nums)) == 7 and all(isinstance(n, int) and 1 <= n <= 49 for n in all_nums)


def ntp_time(server="time.google.com", timeout=5):
    """向 NTP server 查詢 UTC 時間 (精確到秒)"""
    try:
        req = b"\x1b" + 47 * b"\0"
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.settimeout(timeout)
        s.sendto(req, (server, 123))
        data, _ = s.recvfrom(1024)
        s.close()
        if len(data) < 40:
            return None
        ntp_sec = struct.unpack("!I", data[40:44])[0]
        return datetime.fromtimestamp(ntp_sec - 2208988800, tz=timezone.utc)
    except Exception:
        return None


def now_iso():
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def fetch_year(year, timeout=20, retries=3):
    """抓取 lottery.hk 指定年份全部期數（嚴格驗證 7 粒不重複號碼）"""
    url = f"https://lottery.hk/liuhecai/jieguo/{year}"
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as r:
                html = r.read().decode("utf-8", errors="replace")
            break
        except Exception as e:
            last_err = e
            print(f"    ⚠️ 第{attempt + 1}次抓取失敗: {e}")
            time.sleep(2 * (attempt + 1))
    else:
        raise last_err

    rows = re.findall(r"<tr[^>]*>(.*?)</tr>", html, re.DOTALL)
    draws = {}
    for row in rows:
        tds = re.findall(r"<td[^>]*>(.*?)</td>", row, re.DOTALL)
        if len(tds) < 3:
            continue
        draw_no = re.sub(r"<[^>]+>", "", tds[0]).strip()
        date = re.sub(r"<[^>]+>", "", tds[1]).strip()
        num_str = re.findall(r"\d+", re.sub(r"<[^>]+>", " ", tds[2]))
        if re.match(r"^\d{2}/\d{3}$", draw_no) and len(num_str) >= 7:
            main = sorted(int(x) for x in num_str[:6])
            sp = int(num_str[6])
            if is_valid_balls(main, sp):
                draws[draw_no] = {"draw": draw_no, "date": date, "main": main, "special": sp}
    return draws


def fetch_hkjc_graphql(last_n_draw=58, timeout=25, retries=3):
    """單次請求 HKJC 官方 GraphQL API，供開獎、派彩、金多寶三處共用"""
    body = json.dumps({
        "operationName": "marksixResult",
        "variables": {"lastNDraw": last_n_draw},
        "query": HKJC_QUERY,
    }).encode()
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(
                "https://info.cld.hkjc.com/graphql/base/",
                data=body,
                headers={
                    "Content-Type": "application/json",
                    "User-Agent": UA["User-Agent"],
                    "Accept-Encoding": "gzip",
                },
            )
            with urllib.request.urlopen(req, timeout=timeout) as r:
                raw = r.read()
            if raw[:2] == b"\x1f\x8b":
                raw = gzip.decompress(raw)
            data = json.loads(raw.decode("utf-8"))
            items = (data.get("data") or {}).get("lotteryDraws") or []
            if items:
                return items
            last_err = "HKJC GraphQL 回傳空清單"
        except Exception as e:
            last_err = e
            time.sleep(2 * (attempt + 1))
    if isinstance(last_err, Exception):
        raise last_err
    raise RuntimeError(str(last_err))


def extract_hkjc_draws(hkjc_items):
    draws = {}
    for x in hkjc_items:
        dr = x.get("drawResult") or {}
        nos = dr.get("drawnNo") or []
        sp = dr.get("xDrawnNo")
        if len(nos) == 6 and sp is not None:
            main = sorted(int(n) for n in nos)
            sp_int = int(sp)
            if is_valid_balls(main, sp_int):
                dd = (x.get("drawDate") or "")[:10].split("-")
                date = f"{dd[2]}/{dd[1]}/{dd[0]}" if len(dd) == 3 else ""
                dn = f"{int(x['year']) % 100:02d}/{int(x['no']):03d}"
                draws[dn] = {"draw": dn, "date": date, "main": main, "special": sp_int}
    return draws


def update_payouts_from_items(hkjc_items):
    payouts = []
    if os.path.exists(PAYOUTS):
        try:
            with open(PAYOUTS, encoding="utf-8") as f:
                payouts = json.load(f).get("payouts", [])
        except Exception:
            payouts = []
    by_draw = {p["draw"]: p for p in payouts}
    added = 0
    updated = 0

    for x in hkjc_items:
        dr = x.get("drawResult") or {}
        if not dr.get("drawnNo"):
            continue
        lp = x.get("lotteryPool") or {}
        prizes = lp.get("lotteryPrizes") or []
        pmap = {p.get("type"): p for p in prizes}
        t1 = pmap.get(1) or {}
        first_won = (t1.get("winningUnit") or 0) > 0 and t1.get("dividend") not in (None, "")
        first = int(t1["dividend"]) if first_won else lp.get("derivedFirstPrizeDiv")
        if first is None:
            continue
        second = (pmap.get(2) or {}).get("dividend")
        third = (pmap.get(3) or {}).get("dividend")
        turnover = lp.get("totalInvestment")
        tf = 0
        for p in prizes:
            try:
                tf += int(p.get("dividend") or 0) * (p.get("winningUnit") or 0)
            except Exception:
                pass
        tf = round(tf / 10)
        dd = (x.get("drawDate") or "")[:10].split("-")
        date = f"{dd[2]}/{dd[1]}/{dd[0]}" if len(dd) == 3 else ""
        dn = f"{int(x['year']) % 100:02d}/{int(x['no']):03d}"
        entry = {
            "draw": dn,
            "date": date,
            "first": int(first),
            "second": int(second) if second not in (None, "") else 0,
            "third": int(third) if third not in (None, "") else 0,
            "first_won": bool(first_won),
            "turnover": int(turnover) if turnover else None,
            "total_fund": tf,
        }
        old = by_draw.get(dn)
        if old is None:
            by_draw[dn] = entry
            added += 1
        elif old != entry and (entry.get("first") or entry.get("second")):
            by_draw[dn] = entry
            updated += 1

    if not added and not updated:
        print("✅ 派彩已最新, 冇新數據")
        return

    def sk(p):
        yy, nn = p["draw"].split("/")
        return (int(yy), int(nn))

    merged = sorted(by_draw.values(), key=sk, reverse=True)
    with open(PAYOUTS, "w", encoding="utf-8") as f:
        json.dump(
            {"source": "HKJC GraphQL", "updated": time.strftime("%Y-%m-%d"), "count": len(merged), "payouts": merged},
            f,
            ensure_ascii=False,
        )
    print(f"✅ 派彩更新: +{added} 新 / ~{updated} 更新, 共 {len(merged)} 期")


def update_jdb_from_items(hkjc_items):
    snow = [x for x in hkjc_items if x.get("snowballCode")]
    if not snow:
        print("✅ 金多寶: 冇新數據 (近 58 期冇 snowball)")
        return
    jdb = {"source": "HKJC GraphQL (snowballCode)", "count": 0, "draws": []}
    if os.path.exists(JDB):
        try:
            with open(JDB, encoding="utf-8") as f:
                jdb = json.load(f)
        except Exception:
            pass
    have = {d["draw"] for d in jdb.get("draws", [])}
    added = 0
    for x in snow:
        dr = x.get("drawResult") or {}
        nos = dr.get("drawnNo") or []
        sp = dr.get("xDrawnNo")
        if len(nos) != 6 or not sp:
            continue
        main = sorted(int(n) for n in nos)
        sp_int = int(sp)
        if not is_valid_balls(main, sp_int):
            continue
        dn = f"{int(x['year']) % 100:02d}/{int(x['no']):03d}"
        if dn in have:
            continue
        dd = (x.get("drawDate") or "")[:10].split("-")
        jdb["draws"].append({
            "draw": dn,
            "date": f"{dd[2]}/{dd[1]}/{dd[0]}" if len(dd) == 3 else "",
            "main": main,
            "special": sp_int,
            "code": x.get("snowballCode"),
            "name": x.get("snowballName_ch"),
        })
        added += 1
    if not added:
        print("✅ 金多寶已最新, 冇新期")
        return

    def jdb_sk(d):
        yy, nn = d["draw"].split("/")
        return (int(yy), int(nn))

    jdb["draws"].sort(key=jdb_sk, reverse=True)
    jdb["count"] = len(jdb["draws"])
    with open(JDB, "w", encoding="utf-8") as f:
        json.dump(jdb, f, ensure_ascii=False, indent=1)
    print(f"✅ 金多寶更新: +{added} 期, 共 {len(jdb['draws'])} 期")


def main():
    nt = ntp_time()
    if nt:
        hk = nt + timedelta(hours=8)
        print(f"🕐 NTP 校時: {nt.strftime('%Y-%m-%d %H:%M:%S')} UTC = 香港 {hk.strftime('%H:%M:%S')}")
    else:
        print("⚠️ NTP 校時失敗, 用系統時間")
    ts = now_iso()

    if os.path.exists(CACHE):
        with open(CACHE, encoding="utf-8") as f:
            existing = json.loads(f.read())
    else:
        existing = []
    print(f"[{ts}] 現有: {len(existing)} 期")

    # 1. 單次查詢 HKJC 官方 GraphQL (lastNDraw=58)，供開獎、派彩、金多寶共用
    hkjc_items = []
    try:
        hkjc_items = fetch_hkjc_graphql(58)
        print(f"  ✓ HKJC 官方 GraphQL: 取得 {len(hkjc_items)} 筆記錄")
    except Exception as e:
        print(f"  ⚠️ HKJC 官方 GraphQL 失敗: {e}")

    if hkjc_items:
        try:
            update_payouts_from_items(hkjc_items)
        except Exception as e:
            print(f"  ⚠️ 派彩更新失敗: {e}")
        try:
            update_jdb_from_items(hkjc_items)
        except Exception as e:
            print(f"  ⚠️ 金多寶更新失敗: {e}")

    # 2. 合併 lottery.hk 今年 + 舊年 + HKJC 官方開獎結果
    today_year = datetime.now().year
    new_draws = {}
    for y in [today_year, today_year - 1]:
        try:
            ds = fetch_year(y)
            new_draws.update(ds)
            print(f"  ✓ 抓 lottery.hk {y}: {len(ds)} 期")
        except Exception as e:
            print(f"  ✗ lottery.hk {y}: {e}")
        time.sleep(0.8)

    if hkjc_items:
        hk_draws = extract_hkjc_draws(hkjc_items)
        if hk_draws:
            latest_dn = sorted(hk_draws, key=lambda dn: tuple(map(int, dn.split("/"))))[-1]
            print(f"  ✓ HKJC 開獎結果合併: {len(hk_draws)} 期 (最新 {latest_dn})")
            new_draws.update(hk_draws)

    if not new_draws:
        print("❌ 兩個數據源都抓取失敗")
        sys.exit(1)

    def sk(dn):
        yy, nn = dn.split("/")
        return (int(yy), int(nn))

    all_draws = {d["draw"]: d for d in existing}
    all_draws.update(new_draws)
    merged = [all_draws[k] for k in sorted(all_draws, key=sk, reverse=True)]

    if merged == existing:
        print("✅ 開獎號碼已係最新, 冇新數據")
        return

    with open(CACHE, "w", encoding="utf-8") as f:
        json.dump(merged, f, ensure_ascii=False, indent=2)
    added = len(merged) - len(existing)
    print(f"✅ 更新: {len(existing)} → {len(merged)} 期 (+{added})")
    print(f"   最新: {merged[0]['draw']} ({merged[0]['date']})")


if __name__ == "__main__":
    main()
