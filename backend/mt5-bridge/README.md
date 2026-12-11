# CandleMind MetaTrader 5 (MT5) Bridge

MetaTrader 5 (MT5) is a **trading terminal** for Forex, Gold (`XAUUSD`), Indices, and Crypto CFDs — it is **not** a payment gateway. Deposits and withdrawals are handled directly inside your broker's portal (Exness, IC Markets, XM, Deriv, etc.).

CandleMind supports connecting MT5 in **two ways**:

## Option 1: Cloud MT5 via MetaApi (No Windows PC Required)
1. Create a free/paid account on [MetaApi.cloud](https://metaapi.cloud/) and connect your MT5 Demo or Live login + broker server.
2. Copy your **MetaApi Account ID** and **Auth Token**.
3. In CandleMind → **Paper Trading & Brokers** → select **MetaTrader 5 via MetaApi Cloud** and click **Verify & Fetch Balance**.

## Option 2: Self-Hosted Local MT5 Bridge (Windows Desktop MT5)
1. Open your MetaTrader 5 desktop terminal and log in to your **Demo** (recommended first) or **Real** broker account.
2. Install Python dependencies:
   ```bash
   pip install fastapi uvicorn MetaTrader5 pydantic
   ```
3. Start the bridge:
   ```bash
   set MT5_BRIDGE_TOKEN=my-secret-bridge-token
   uvicorn mt5_bridge_server:app --host 0.0.0.0 --port 8765
   ```
4. In CandleMind → **Paper Trading & Brokers** → select **MetaTrader 5 via Self-Hosted MT5 Bridge**, enter `http://<YOUR_WINDOWS_IP>:8765`, your MT5 login, and `my-secret-bridge-token`, then verify and test with **Dry-Run Validate Order** first.
