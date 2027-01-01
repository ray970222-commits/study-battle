# 對戰教室

數學（國小三年級除法）和國語（實用成語）的對戰測驗。

- math.js：除法題目，數字隨機產生
- idioms.js：成語、意思、例句和選項
- battle_assets/：對戰模組，和 gsat-vocab、japanese-learning 是同一份，要改就三邊一起換

改完題庫執行 `node tools/check.js`；換過 battle_assets 執行 `python3 tools/battle_hash.py`。

成語插圖：說明和清單在 art/INSTRUCTIONS.md，圖放 art/incoming/，執行 `python3 tools/import_art.py` 就會出現在網站上。
