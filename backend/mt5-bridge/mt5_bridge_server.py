"""
CandleMind Self-Hosted MetaTrader 5 (MT5) Bridge Server
Run on a Windows machine where the MetaTrader 5 terminal is logged into your broker (Demo or Real).

Install dependencies:
  pip install fastapi uvicorn MetaTrader5 pydantic

Run:
  set MT5_BRIDGE_TOKEN=your-secret-token
  uvicorn mt5_bridge_server:app --host 0.0.0.0 --port 8765
"""

import os
from typing import Optional
from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel

try:
    import MetaTrader5 as mt5
except ImportError:
    mt5 = None

BRIDGE_TOKEN = os.getenv("MT5_BRIDGE_TOKEN", "candlemind-mt5-bridge-token")

app = FastAPI(title="CandleMind MT5 Bridge", version="1.0.0")


class OrderPayload(BaseModel):
    symbol: str
    side: str  # BUY or SELL
    volume: float
    stop_loss: Optional[float] = None
    take_profit: Optional[float] = None
    dry_run: bool = False


def verify_auth(authorization: Optional[str]):
    if not authorization or authorization != f"Bearer {BRIDGE_TOKEN}":
        raise HTTPException(status_code=401, detail="Invalid MT5 bridge bearer token")


def ensure_mt5():
    if mt5 is None:
        raise HTTPException(
            status_code=500,
            detail="MetaTrader5 Python package is not installed. Run on Windows with MT5 terminal installed.",
        )
    if not mt5.initialize():
        raise HTTPException(status_code=500, detail=f"MT5 initialize() failed: {mt5.last_error()}")


@app.get("/account")
def get_account(authorization: Optional[str] = Header(default=None)):
    verify_auth(authorization)
    ensure_mt5()
    info = mt5.account_info()
    if info is None:
        raise HTTPException(status_code=500, detail="Could not fetch MT5 account_info()")
    return {
        "login": info.login,
        "server": info.server,
        "company": info.company,
        "currency": info.currency,
        "balance": info.balance,
        "equity": info.equity,
        "margin_free": info.margin_free,
        "leverage": info.leverage,
        "trade_mode": "DEMO" if info.trade_mode == mt5.ACCOUNT_TRADE_MODE_DEMO else "REAL",
    }


@app.post("/order/validate")
def validate_order(payload: OrderPayload, authorization: Optional[str] = Header(default=None)):
    verify_auth(authorization)
    ensure_mt5()
    symbol = payload.symbol.upper()
    if not mt5.symbol_select(symbol, True):
        raise HTTPException(status_code=400, detail=f"Symbol {symbol} not available on this MT5 broker")
    tick = mt5.symbol_info_tick(symbol)
    if tick is None:
        raise HTTPException(status_code=400, detail=f"No live price tick for {symbol}")
    price = tick.ask if payload.side.upper() == "BUY" else tick.bid
    return {
        "valid": True,
        "order_id": "MT5_DRY_RUN_VALID",
        "symbol": symbol,
        "side": payload.side.upper(),
        "volume": payload.volume,
        "price": price,
    }


@app.post("/order")
def place_order(payload: OrderPayload, authorization: Optional[str] = Header(default=None)):
    verify_auth(authorization)
    ensure_mt5()
    symbol = payload.symbol.upper()
    side = payload.side.upper()
    if side not in ("BUY", "SELL"):
        raise HTTPException(status_code=400, detail="Side must be BUY or SELL")
    if not mt5.symbol_select(symbol, True):
        raise HTTPException(status_code=400, detail=f"Symbol {symbol} not found on this MT5 broker")

    tick = mt5.symbol_info_tick(symbol)
    if tick is None:
        raise HTTPException(status_code=400, detail=f"No live tick for {symbol}")

    order_type = mt5.ORDER_TYPE_BUY if side == "BUY" else mt5.ORDER_TYPE_SELL
    price = tick.ask if side == "BUY" else tick.bid

    request = {
        "action": mt5.TRADE_ACTION_DEAL,
        "symbol": symbol,
        "volume": float(payload.volume),
        "type": order_type,
        "price": price,
        "deviation": 20,
        "magic": 202612,
        "comment": "CandleMind Live Order",
        "type_time": mt5.ORDER_TIME_GTC,
        "type_filling": mt5.ORDER_FILLING_IOC,
    }
    if payload.stop_loss:
        request["sl"] = float(payload.stop_loss)
    if payload.take_profit:
        request["tp"] = float(payload.take_profit)

    result = mt5.order_send(request)
    if result is None or result.retcode != mt5.TRADE_RETCODE_DONE:
        raise HTTPException(
            status_code=400,
            detail=f"MT5 order rejected: {getattr(result, 'comment', mt5.last_error())}",
        )

    return {
        "order_id": str(result.order),
        "deal_id": str(result.deal),
        "symbol": symbol,
        "side": side,
        "volume": payload.volume,
        "price": result.price,
        "retcode": result.retcode,
    }
