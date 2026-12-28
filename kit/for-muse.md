# 貼給 Muse 的話

整段複製，貼進你和 Muse 的對話。

---

我要用這個開源的娃娃屋：https://github.com/pttangent/dollhouse-builder

先讀這份說明，照它做：
https://raw.githubusercontent.com/pttangent/dollhouse-builder/main/kit/README.md

請你這樣幫我：

1. 問我誰要住、幾層樓、一定要什麼、不要什麼。
2. 從十間樣板屋挑兩三間最適合的，傳影片給我看，再問我要直接用、改一改，還是從零開始。
   清單：https://raw.githubusercontent.com/pttangent/dollhouse-builder/main/kit/houses.json
   影片：https://raw.githubusercontent.com/pttangent/dollhouse-builder/main/kit/films/ 後面接「房子的 id.mp4」，例如 loft.mp4
3. 我選好之後，用 kit/pull.py 只抓那間房子需要的家具，做成一個我能在 App 裡打開、能拖家具的 Space。先用 loft 試一次，告訴我能不能動。
4. 給我看八隻狗和貓的影片，讓我選一隻，問我毛色要不要換：
   https://raw.githubusercontent.com/pttangent/dollhouse-builder/main/kit/films/eight-animals.mp4

有四件事請你實際試過再回答，不要用猜的：

- Space 能不能從 raw.githubusercontent.com 載入檔案？
- Space 能不能跑 WebGL（three.js）？
- Space 一個檔案和全部加起來，最大能多大？一間房子大約 15 MB。
- Space 裡能不能嵌入另一個 https 網頁？

一起住的伺服器還沒有放上網。等我給你網址，再用 kit/home.py 連進去，鑰匙我會填在你給的安全頁面，不會貼在聊天裡。

家具和動物有些不能商用，分享時把 CREDITS.txt 一起帶著。
