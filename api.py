from __future__ import annotations
import asyncio, json, math, os, re, sqlite3, time
from datetime import datetime, timezone
from pathlib import Path
from contextlib import contextmanager
from typing import Any
import httpx
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

BASE = Path(__file__).resolve().parent
DATA = Path(os.getenv("GENOVEX_DATA", BASE / "data"))
DATA.mkdir(parents=True, exist_ok=True)
DB = DATA / "genovex.sqlite3"
DEX = "https://api.dexscreener.com"
APP = FastAPI(title="GENOVEX API", version="2.3.0")
LAST_SCAN_AT = 0.0
SCAN_COOLDOWN = max(10, int(os.getenv("SCAN_COOLDOWN_SECONDS", "30")))

def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")

def safe_float(v):
    try:
        n = float(v)
        return n if math.isfinite(n) else None
    except (TypeError, ValueError):
        return None

def safe_int(v):
    try: return int(v) if v is not None else None
    except (TypeError, ValueError): return None

def clamp(v, lo=0, hi=100):
    return max(lo, min(hi, float(v)))

def make_genome(pair: dict[str, Any]) -> dict[str, Any]:
    liq = safe_float((pair.get("liquidity") or {}).get("usd"))
    vol = safe_float((pair.get("volume") or {}).get("h24"))
    tx = (pair.get("txns") or {}).get("h24") or {}
    buys, sells = safe_int(tx.get("buys")), safe_int(tx.get("sells"))
    total = buys + sells if buys is not None and sells is not None else 0
    buy_share = 100 * buys / total if total and buys is not None else None
    vol_liq = vol / liq if vol is not None and liq else None
    created = safe_float(pair.get("pairCreatedAt"))
    age_h = max(0, (datetime.now(timezone.utc).timestamp()*1000-created)/3_600_000) if created else None
    liquidity_score = clamp((math.log10(max(liq, 1))-2)*25) if liq is not None else None
    activity_score = clamp((vol_liq or 0)*100) if vol_liq is not None else None
    recency_score = clamp(100-age_h*2) if age_h is not None else None
    genes = [
      ("Pool liquidity", liquidity_score, "Reported pool liquidity; not proof funds are locked."),
      ("24h buy share", buy_share, "Share of reported 24h transactions that were buys."),
      ("Volume / liquidity", activity_score, "Trading activity relative to reported pool liquidity."),
      ("Pool age", recency_score, "Recency indicator; newer is not inherently better."),
      ("Wallet behaviour", None, "Wallet-level transaction histories are not connected."),
      ("Holder distribution", None, "Reliable holder-balance snapshots are not connected."),
      ("Social attention", None, "No social-data source is connected."),
      ("Developer behaviour", None, "Creator attribution and authority checks are not connected."),
      ("Genome evolution", None, "Requires repeated observations over time.")
    ]
    known = sum(g[1] is not None for g in genes)
    observed = [g[1] for g in genes[:4] if g[1] is not None]
    activity = round(sum(observed)/len(observed), 1) if observed else None
    return {"coverage": round(known/len(genes)*100), "genes":[
      {"name":n,"score":None if s is None else round(clamp(s),1),
       "status":"Observed" if s is not None else "Not connected","meaning":m}
      for n,s,m in genes],
      "activity_index":activity, "method":"Descriptive indicator; not a prediction of returns."}

def risk_flags(pair):
    flags=[]
    liq=safe_float((pair.get("liquidity") or {}).get("usd"))
    vol=safe_float((pair.get("volume") or {}).get("h24"))
    tx=(pair.get("txns") or {}).get("h24") or {}
    buys,sells=safe_int(tx.get("buys")),safe_int(tx.get("sells"))
    if liq is not None and liq < 10000:
        flags.append(("HIGH","Thin reported liquidity","Low liquidity can amplify slippage and make exits difficult."))
    elif liq is not None and liq < 30000:
        flags.append(("MEDIUM","Limited reported liquidity","Check executable liquidity and price impact."))
    if buys is not None and sells is not None and sells > buys*1.5:
        flags.append(("MEDIUM","Sell activity dominates","Reported 24h sells materially exceed buys."))
    if liq and vol is not None and vol/max(liq,1)>10:
        flags.append(("MEDIUM","Unusually high volume / liquidity","Could reflect rapid turnover, bots or noisy activity; investigate."))
    if not flags:
        flags.append(("INFO","No basic rule triggered","Not a safety certification or rug-pull check."))
    return [{"severity":s,"flag":t,"reason":w} for s,t,w in flags]

@contextmanager
def db():
    con=sqlite3.connect(DB, timeout=20)
    con.row_factory=sqlite3.Row
    con.execute('PRAGMA busy_timeout=20000')
    con.execute('PRAGMA journal_mode=WAL')
    con.execute("""CREATE TABLE IF NOT EXISTS observations(
      id INTEGER PRIMARY KEY AUTOINCREMENT, token_address TEXT NOT NULL, chain_id TEXT,
      token_name TEXT, symbol TEXT, price_usd REAL, liquidity_usd REAL, volume_24h REAL,
      buys_24h INTEGER, sells_24h INTEGER, pair_address TEXT, pair_created_at INTEGER,
      observed_at TEXT NOT NULL, raw_json TEXT NOT NULL, genome_json TEXT NOT NULL)""")
    con.execute("CREATE INDEX IF NOT EXISTS idx_obs_token_time ON observations(chain_id, token_address, observed_at)")
    con.execute("CREATE INDEX IF NOT EXISTS idx_obs_time ON observations(observed_at)")
    con.commit()
    try:
        yield con
    finally:
        con.close()

def row_dict(r):
    d=dict(r)
    d["genome"]=json.loads(d.pop("genome_json"))
    d.pop("raw_json",None)
    return d

@APP.get("/")
async def home():
    return FileResponse(BASE/"static"/"index.html")

@APP.get("/api/health")
async def health():
    return {"status":"ok","version":"2.3.0","chain":"solana","timestamp":now_iso()}

@APP.get("/api/dashboard")
async def dashboard():
    with db() as con:
        total=con.execute("SELECT COUNT(*) n FROM observations").fetchone()["n"]
        unique=con.execute("SELECT COUNT(DISTINCT chain_id || ':' || token_address) n FROM observations").fetchone()["n"]
        avg=con.execute("""SELECT AVG(liquidity_usd) n FROM observations o
          JOIN (SELECT chain_id,token_address,MAX(id) mid FROM observations
          GROUP BY chain_id,token_address) x ON o.id=x.mid""").fetchone()["n"]
        latest=con.execute("""SELECT o.* FROM observations o JOIN
          (SELECT chain_id,token_address,MAX(id) mid FROM observations
          GROUP BY chain_id,token_address) x ON o.id=x.mid
          ORDER BY o.observed_at DESC LIMIT 12""").fetchall()
    return {"observations":total,"unique_tokens":unique,"average_liquidity":avg,
            "latest":[row_dict(r) for r in latest]}

@APP.get("/api/tokens")
async def tokens(q: str="", sort: str="newest", limit: int=Query(250,ge=1,le=1000)):
    order={"newest":"o.observed_at DESC","liquidity":"o.liquidity_usd DESC",
           "volume":"o.volume_24h DESC","activity":"o.id DESC"}.get(sort,"o.observed_at DESC")
    with db() as con:
        rows=con.execute(f"""SELECT o.* FROM observations o JOIN
          (SELECT chain_id,token_address,MAX(id) mid FROM observations GROUP BY chain_id,token_address) x
          ON o.id=x.mid WHERE lower(COALESCE(o.token_name,'') || ' ' || COALESCE(o.symbol,'') || ' ' || o.token_address) LIKE ?
          ORDER BY {order} LIMIT ?""",(f"%{q.lower()}%",limit)).fetchall()
    result=[row_dict(r) for r in rows]
    if sort=="activity":
        result.sort(key=lambda x:x["genome"].get("activity_index") or -1, reverse=True)
    return {"tokens":result}

@APP.get("/api/token/{address}")
async def token_detail(address: str, chain: str = Query("solana", min_length=1, max_length=32)):
    with db() as con:
        latest=con.execute("SELECT * FROM observations WHERE token_address=? AND chain_id=? ORDER BY id DESC LIMIT 1",(address,chain)).fetchone()
        history=con.execute("SELECT observed_at,price_usd,liquidity_usd,volume_24h FROM observations WHERE token_address=? AND chain_id=? ORDER BY id",(address,chain)).fetchall()
    if not latest: raise HTTPException(404,"Token not found in GENOVEX observations")
    d=row_dict(latest)
    d["history"]=[dict(x) for x in history]
    d["risk_flags"]=risk_flags(json.loads(latest["raw_json"]).get("pair",{}))
    return d

@APP.get("/api/risk")
async def risk():
    with db() as con:
        rows=con.execute("""SELECT o.* FROM observations o JOIN
          (SELECT chain_id,token_address,MAX(id) mid FROM observations GROUP BY chain_id,token_address) x ON o.id=x.mid
          ORDER BY o.observed_at DESC LIMIT 300""").fetchall()
    out=[]
    for r in rows:
        d=row_dict(r)
        raw=json.loads(r["raw_json"])
        for f in risk_flags(raw.get("pair",{})):
            out.append({"token_name":d["token_name"],"symbol":d["symbol"],"token_address":d["token_address"],"chain_id":d["chain_id"],**f})
    return {"flags":out}

@APP.get("/api/evolution")
async def evolution():
    with db() as con:
        rows=con.execute("""SELECT token_address,chain_id,MAX(token_name) token_name,MAX(symbol) symbol,
          COUNT(*) observations,MIN(observed_at) first_seen,MAX(observed_at) last_seen
          FROM observations GROUP BY chain_id,token_address ORDER BY last_seen DESC LIMIT 250""").fetchall()
        result=[]
        for r in rows:
            hist=con.execute("SELECT price_usd,liquidity_usd FROM observations WHERE token_address=? AND chain_id=? ORDER BY id",(r["token_address"],r["chain_id"])).fetchall()
            first=hist[0]["price_usd"] if hist else None
            last=hist[-1]["price_usd"] if hist else None
            change=((last/first)-1)*100 if first not in (None,0) and last is not None else None
            result.append({**dict(r),"latest_price":last,"latest_liquidity":hist[-1]["liquidity_usd"] if hist else None,"price_change_pct":change})
    return {"tokens":result}

@APP.post("/api/scan")
async def scan():
    global LAST_SCAN_AT
    now = time.monotonic()
    if now - LAST_SCAN_AT < SCAN_COOLDOWN:
        wait = max(1, int(SCAN_COOLDOWN - (now - LAST_SCAN_AT)))
        raise HTTPException(429, f"Please wait {wait}s before starting another market scan.")
    LAST_SCAN_AT = now
    headers={"User-Agent":"GENOVEX/2.0"}
    timeout=httpx.Timeout(12.0,connect=5.0)
    limits=httpx.Limits(max_connections=20,max_keepalive_connections=10)
    async with httpx.AsyncClient(timeout=timeout,headers=headers,limits=limits) as client:
        try:
            resp=await client.get(f"{DEX}/token-profiles/latest/v1")
            resp.raise_for_status()
            profiles=resp.json()
        except Exception as e:
            raise HTTPException(502,f"Token discovery provider unavailable: {type(e).__name__}")
        sol=[p for p in profiles if p.get("chainId")=="solana" and p.get("tokenAddress")]
        sem=asyncio.Semaphore(12)
        async def fetch(profile):
            address=profile["tokenAddress"]
            async with sem:
                try:
                    r=await client.get(f"{DEX}/token-pairs/v1/solana/{address}")
                    r.raise_for_status()
                    pairs=r.json()
                    if not isinstance(pairs,list) or not pairs: return None
                    pair=max(pairs,key=lambda x:safe_float((x.get("liquidity") or {}).get("usd")) or 0)
                    base=pair.get("baseToken") or {}
                    return {"address":address,"chain":"solana",
                      "name":base.get("name") or profile.get("description") or "Unknown",
                      "symbol":base.get("symbol") or "—","price":safe_float(pair.get("priceUsd")),
                      "liquidity":safe_float((pair.get("liquidity") or {}).get("usd")),
                      "volume":safe_float((pair.get("volume") or {}).get("h24")),
                      "buys":safe_int(((pair.get("txns") or {}).get("h24") or {}).get("buys")),
                      "sells":safe_int(((pair.get("txns") or {}).get("h24") or {}).get("sells")),
                      "pair":pair.get("pairAddress"),"created":pair.get("pairCreatedAt"),
                      "observed":now_iso(),"raw":{"profile":profile,"pair":pair},
                      "genome":make_genome(pair)}
                except Exception:
                    return None
        # The provider feed can be large. Cap work per scan and run requests concurrently.
        selected=sol[:80]
        results=await asyncio.gather(*(fetch(p) for p in selected))
        rows=[x for x in results if x]
    with db() as con:
        con.executemany("""INSERT INTO observations
          (token_address,chain_id,token_name,symbol,price_usd,liquidity_usd,volume_24h,
           buys_24h,sells_24h,pair_address,pair_created_at,observed_at,raw_json,genome_json)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
          [(x["address"],x["chain"],x["name"],x["symbol"],x["price"],x["liquidity"],x["volume"],
            x["buys"],x["sells"],x["pair"],x["created"],x["observed"],
            json.dumps(x["raw"]),json.dumps(x["genome"])) for x in rows])
        con.commit()
    return {"status":"complete","profiles_found":len(sol),"checked":len(selected),"saved":len(rows),
            "failed_or_empty":len(selected)-len(rows),"observed_at":now_iso()}


# X Layer support. Market discovery is supplied by DexScreener; RPC/on-chain
# enrichment can be added independently without coupling it to market listings.
XLAYER_CHAIN_ID = "xlayer"

async def fetch_chain_token(client: httpx.AsyncClient, chain: str, address: str):
    try:
        r = await client.get(f"{DEX}/token-pairs/v1/{chain}/{address}")
        r.raise_for_status()
        pairs = r.json()
        if not isinstance(pairs, list) or not pairs:
            return None
        pair = max(pairs, key=lambda x: safe_float((x.get("liquidity") or {}).get("usd")) or 0)
        base = pair.get("baseToken") or {}
        # The requested address may be either side of a pair. Keep the requested
        # address as the lookup identity and use the matching token metadata.
        if (base.get("address") or "").lower() != address.lower():
            quote = pair.get("quoteToken") or {}
            if (quote.get("address") or "").lower() == address.lower():
                base = quote
        return {"address": address, "chain": chain,
          "name": base.get("name") or "Unknown", "symbol": base.get("symbol") or "—",
          "price": safe_float(pair.get("priceUsd")),
          "liquidity": safe_float((pair.get("liquidity") or {}).get("usd")),
          "volume": safe_float((pair.get("volume") or {}).get("h24")),
          "buys": safe_int(((pair.get("txns") or {}).get("h24") or {}).get("buys")),
          "sells": safe_int(((pair.get("txns") or {}).get("h24") or {}).get("sells")),
          "pair": pair.get("pairAddress"), "created": pair.get("pairCreatedAt"),
          "observed": now_iso(), "raw": {"pair": pair}, "genome": make_genome(pair)}
    except Exception:
        return None

def save_observation(x):
    with db() as con:
        con.execute("""INSERT INTO observations
          (token_address,chain_id,token_name,symbol,price_usd,liquidity_usd,volume_24h,
           buys_24h,sells_24h,pair_address,pair_created_at,observed_at,raw_json,genome_json)
          VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
          (x["address"], x["chain"], x["name"], x["symbol"], x["price"], x["liquidity"],
           x["volume"], x["buys"], x["sells"], x["pair"], x["created"], x["observed"],
           json.dumps(x["raw"]), json.dumps(x["genome"])))
        con.commit()

@APP.get("/api/xlayer/health")
async def xlayer_health():
    async with httpx.AsyncClient(timeout=httpx.Timeout(8.0, connect=4.0)) as client:
        try:
            r = await client.post("https://rpc.xlayer.tech", json={
                "jsonrpc":"2.0","id":1,"method":"eth_chainId","params":[]})
            r.raise_for_status()
            payload = r.json()
            chain_id = int(payload.get("result", "0x0"), 16)
            return {"status":"connected" if chain_id == 196 else "unexpected_chain",
                    "chain_id":chain_id, "expected_chain_id":196, "timestamp":now_iso()}
        except Exception as e:
            return {"status":"unavailable","detail":type(e).__name__,"expected_chain_id":196}

@APP.post("/api/xlayer/scan")
async def xlayer_scan():
    global LAST_SCAN_AT
    now = time.monotonic()
    if now - LAST_SCAN_AT < SCAN_COOLDOWN:
        wait = max(1, int(SCAN_COOLDOWN - (now - LAST_SCAN_AT)))
        raise HTTPException(429, f"Please wait {wait}s before starting another market scan.")
    LAST_SCAN_AT = now
    async with httpx.AsyncClient(timeout=httpx.Timeout(12.0, connect=5.0),
                                 headers={"User-Agent":"GENOVEX/2.2"}) as client:
        try:
            resp = await client.get(f"{DEX}/token-profiles/latest/v1")
            resp.raise_for_status()
            profiles = resp.json()
        except Exception as e:
            raise HTTPException(502, f"Token discovery provider unavailable: {type(e).__name__}")
        candidates = [p for p in profiles if str(p.get("chainId","")).lower() in
                      ("xlayer","x-layer") and p.get("tokenAddress")][:60]
        sem = asyncio.Semaphore(10)
        async def one(p):
            async with sem:
                return await fetch_chain_token(client, "xlayer", p["tokenAddress"])
        found = await asyncio.gather(*(one(p) for p in candidates))
        rows = [x for x in found if x]
    for x in rows: save_observation(x)
    return {"status":"complete","profiles_found":len(candidates),"checked":len(candidates),
            "saved":len(rows),"failed_or_empty":len(candidates)-len(rows),"observed_at":now_iso()}

@APP.post("/api/xlayer/lookup/{address}")
async def xlayer_lookup(address: str):
    if not re.fullmatch(r"0x[a-fA-F0-9]{40}", address):
        raise HTTPException(400, "Enter a valid 42-character EVM contract address.")
    async with httpx.AsyncClient(timeout=httpx.Timeout(12.0, connect=5.0),
                                 headers={"User-Agent":"GENOVEX/2.2"}) as client:
        x = await fetch_chain_token(client, "xlayer", address)
    if not x:
        raise HTTPException(404, "No supported X Layer market pair was found for this address. The contract may exist without a tracked market.")
    save_observation(x)
    return {"status":"saved","token":x}


APP.mount("/static",StaticFiles(directory=BASE/"static"),name="static")
