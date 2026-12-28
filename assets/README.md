# 目錄怎麼來的

## 重做目錄
```
python3 assets/fetch.py          # 從 Poly Haven 下載，核對 md5
sh assets/train.sh               # 從列車導出（要裝好 Chrome 和 npm ci）
python3 assets/remote.py [id,id] # 在有顯示卡的機器上整理：方向、原點、減面、縮圖
python3 assets/panes.py          # 把變黑的玻璃改回透明
blender -b --factory-startup -P assets/soft.py -- 0 1      # 圓潤版：只收銳角
blender -b --factory-startup -P assets/portrait.py -- 0 1  # 圓潤版的目錄圖
python3 assets/finishes.py       # 地板和牆面材質
python3 assets/catalogue.py      # 合成 catalogue.json
```
加一件：在 `assets/things.py` 加一行，或在 `assets/made/<批次>/` 加一個函式和一筆 `things.json`，在 `assets/classify.json` 寫上用途和風格，再跑上面最後兩步。最後跑 `python3 examples/node/pictures.py`（預覽圖用的小貼圖）和 `node kit/make.mjs`（給 agent 的清單）。原始檔在 `.work/raw/`，不進 git。

## 遠端顯示卡（選用）
烘焙可以交給另一台有顯示卡的電腦。把環境變數 `DOLLHOUSE_REMOTE` 指到一個資料夾，裡面放 `gpu_mac.py`（提供 `node_address()` 和 `read_key()`）和 `gpu_runner.py`（送出、查詢、取回）。沒有設定就用本機的 Blender。鑰匙不要寫進這個資料夾。指令裡的目標名稱 `5090` 就是指這台遠端電腦。

## 踩過的坑
- 列車房間裡的東西是斜放的，取出來要轉到佔地最小的角度，再看縮圖決定哪一面是正面（`assets/turn.json`）。
- 從成品拆件時，腳底比地板低一根頭髮，用 `y>=0` 會把桌腳切掉。
- 16 GB 記憶體的電腦同時開四個 Blender 會被拖死。本機一次一個。
- 封閉的房間只靠窗光，物理上對，娃娃屋看起來是黑的。看不見的天花板和前牆要微微發光。
- Windows 版 Blender 的去噪檔在 `blender.shared`，不在主程式旁邊。
