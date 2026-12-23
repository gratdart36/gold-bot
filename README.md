# Emevine Signal Bot (PWA)

Deploy: drag this folder onto https://app.netlify.com/drop (no build step).

- React app (index.html, app.js, engine.js). Prices: Deriv public WebSocket, no key.
- Signals use closed candles only. REVERSAL: CRT sweep + momentum, score 75+. TREND: trend score of 5+ (80%+).
- Confidence is a rule score, not a tested win rate. Demo-trade first.

## Auto trading (paper only)
XAUUSD only, $200 simulated balance, 0.01 lot, TP $5, SL $4, $0.30 assumed spread, max 2 open.
Protection: $12 daily loss limit, 30 min pause after 2 losses, stops at $170, no entries near high-impact USD news.
Runs only while the app is open. No real orders are sent. Win rate is not guaranteed.
