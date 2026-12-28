# 娃娃屋建造引擎

[English](README.en.md)

![電腦上的畫面：兩層樓的娃娃屋，左邊是家具目錄](docs/page.jpg)

在瀏覽器裡蓋一棟有家具的娃娃屋。挑一間樣板屋來改、自己從頭畫，或和你的 AI 助手一起蓋。

```bash
git clone https://github.com/pttangent/dollhouse-builder
```

```bash
cd dollhouse-builder
```

```bash
python3 serve.py --open
```

瀏覽器會打開 http://127.0.0.1:5190 。終端機開著就能一直用，按 Ctrl+C 結束；這個號碼被佔用時加 `--port 5200`。不用安裝套件，也不用打包。只需要 Python 3；命令列的檢查、畫圖，另外需要 Node 22 以上。

## 可以做什麼

- **拖動式建造。** 家具從物品欄拖進房間，會靠牆、對齊，放不下會變紅。門、窗、牆壁、樓梯和整間房也都用拖的。手機上用一隻手指就行。
- **十間樣板屋。** loft、三種中庭、三合院、京町家、透天厝、玻璃屋、穀倉、高腳屋。打開就能住，每一件都能搬。
- **AI 助手是設計師。** 它決定誰住、要哪些房間、東西放哪裡，工具替它算公分，放不下會說清楚是什麼擋住了。你放過的東西它不會動。
- **照裝修的規格檢查。** 走道夠不夠寬、門開不開得了、馬桶前站不站得下，會用白話告訴你，不需要懂圖紙。
- **光是活的。** 從早到晚拖動時間，陽光和燈會跟著變，不用先烘焙。燈就是物品，放下去就會亮，可以調亮度和冷暖。
- **圓圓軟軟，也能換畫風。** 預設沒有刺人的銳角，光很柔。整間房子或單獨一件家具，都能換成寫實、水彩、鉛筆或黏土。
- **帶得走。** 可以存成連結、JSON、GLB 模型、給師傅看的圖紙、照片和素材清單。

| 早上、中午、傍晚、晚上 | 圓潤、寫實、水彩、鉛筆 | 手機 |
|---|---|---|
| ![四個時間的同一棟房子](handbook/pictures/hours.jpg) | ![四種畫風的同一間客廳](handbook/pictures/looks.jpg) | <img src="docs/phone.jpg" width="220" alt="手機上的畫面"> |

## 讓 AI 來蓋

最簡單的方法：把這個資料夾交給你的 AI，說「讀 AGENTS.md，幫我蓋一個兩個人和一隻狗住的家」。它會挑一間最接近的樣板屋，改成你的，看過圖再給你連結，你再自己拖著改。

![十間樣板屋](docs/houses.jpg)

[看十間一起旋轉的影片](kit/films/all-ten.mp4)

| 你的 AI | 怎麼接 |
|---|---|
| 能用終端機（Claude Code、Codex……） | 讀 [AGENTS.md](AGENTS.md)，或 `python3 dh.py --help` |
| 支援 MCP | `python3 dh.py mcp`，或伺服器開著時連 `http://127.0.0.1:5190/mcp` |
| 能操作網頁 | `await window.house.help()` |
| 只能聊天 | 給它 `AGENTS.md`、`web/llms.txt` 和 `web/catalogue-short.txt`，請它寫一個 `house.json`，再把檔案拖進頁面 |

Claude Code 在這個資料夾裡執行：

```bash
claude mcp add --transport stdio dollhouse -- python3 "$PWD/dh.py" mcp
```

頁面上的輸入框只是一個插座，沒有附 AI。接上你自己的助手或模型網址才會回答。細節在 [web/connect.txt](web/connect.txt)。

[handbook/](handbook/README.md) 是給 AI 的新人手冊：怎麼跟不懂裝修的人說話、什麼時候該問、不要亂動人放的東西。常見問題都配了對比圖，例如「為什麼要烘焙」。

## 生活與建造

畫面上方可以切換。建造時擺家具、改房子；生活時只留後面的外牆，其他的牆在地上留白線，看狗和貓在裡面過日子。點頭像，鏡頭跟著牠；下面選牠要做什麼；屋裡的光跟著你電腦的時間走。不用伺服器，居民記在你的瀏覽器裡。

## 一起住

![兩隻動物在沙發上看書，另外兩隻坐著](docs/together.jpg)

把房子開給朋友，每個人選一隻狗或貓住進來，可以換毛色。牠們會看書、做飯、打電動、洗澡、睡覺，也會自己找事做；兩隻在同一個地方，就一起做。只有你允許的人進得來。每個人的 AI 可以替他住、替他回訊息。

```bash
node together/local.mjs
```

需要 Node 22。放上網的方法在 [together/README.md](together/README.md)。給 Muse 這類雲端 AI 的家具目錄、樣板屋介紹、旋轉影片和連線程式在 [kit/](kit/README.md)。

## 放到網路上

`web/` 整個資料夾放到任何靜態網站空間，就能建造、換光、換畫風和匯出。需要 `serve.py` 的是：AI 即時一起編輯、MCP、手冊問答和烘焙。

伺服器預設只聽自己這台電腦，沒有帳號和登入。不要直接開到公開網路上。

## 烘焙

平常不用。想留一張光影更細的照片時才按，需要裝 [Blender](https://www.blender.org)。改了格局，舊的照片會作廢，頁面自動回到即時光。

## 素材和授權

程式是 [MIT](LICENSE)。家具不全是同一種授權：

| 開頭 | 來源 | 授權 |
|---|---|---|
| `ph-` | [Poly Haven](https://polyhaven.com) | CC0，可商用 |
| `mk-` | 這裡用程式做的 | CC0，可商用 |
| `dc-` `dh-` `fs-` | 夢遊列車、第一棟娃娃屋、Formosa Sports 的植物 | CC BY-NC 4.0，**不可商用，要標作者** |
| `web/public/people/` | 八隻狗和貓，和牠們的動作 | CC BY-NC 4.0，**不可商用，要標作者** |

房子裡只要有一件非商用的東西，整棟就不可商用。目錄勾「只看 CC0」就能避開。完整說明在 [LICENSE-ASSETS.md](LICENSE-ASSETS.md)。

## 還沒確認的

- 手機是用 Chrome 模擬的，還沒在很多真的手機上試過。
- 「一起住」在這台電腦和 Cloudflare 的模擬環境試過，還沒有很多人同時住過。
- 建議和檢查是給你參考的。真的要施工，結構、水電和法規請找當地的專業人士。

## 想改它

先讀 [SPEC.md](SPEC.md)，各部分怎麼接都寫在那裡。

| 位置 | 內容 |
|---|---|
| `web/core/` | 平面、擺放、檢查、生成。純 JavaScript，不碰畫面 |
| `web/view/`、`web/ui/` | 畫面、光、編輯介面（three.js） |
| `web/agent.js` | `window.house` 的全部指令 |
| `server/`、`dh.py` | 伺服器、MCP、烘焙、命令列 |
| `assets/` | 目錄怎麼來的，[怎麼加一件家具](assets/README.md) |

用起來不必安裝任何東西；跑測試才需要：

```bash
npm install
```

```bash
npm test
```

```bash
python3 -m unittest discover -s tests/server
```
