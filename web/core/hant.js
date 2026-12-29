// Made by assets/hant.py. The page is written in Simplified Chinese, Traditional is made from it when it is shown.
const pairs='万萬与與专專业業丛叢东東丝絲两兩个個为為举舉么麼乐樂乡鄉书書于於云雲亚亞产產仅僅从從仓倉仪儀们們会會伞傘传傳体體侣侶侧側俩倆储儲儿兒兰蘭关關养養内內册冊写寫农農冲衝净淨凉涼凑湊击擊刚剛删刪别別制製剑劍办辦务務动動区區千韆单單卜蔔占佔卧臥卫衛卷捲厅廳厘釐厨廚双雙发發变變叠疊叶葉号號叹嘆后後吓嚇吗嗎听聽响響喷噴团團园園囱囪围圍国國图圖圆圓块塊垫墊墙牆声聲壳殼壶壺处處备備复複够夠头頭夹夾奖獎妆妝婴嬰学學宝寶实實宠寵宽寬寝寢对對导導尘塵层層屉屜属屬岁歲岛島币幣师師帐帳帘簾带帶帮幫干乾并並应應废廢开開弃棄张張弯彎弹彈当當录錄怀懷态態悬懸懒懶戏戲户戶托託扩擴扫掃抢搶护護择擇挂掛挡擋挤擠挥揮换換搁擱搅攪携攜摄攝摆擺摇搖摊攤撑撐数數斗鬥断斷无無旧舊时時显顯晒曬晕暈暂暫术術机機权權杆桿条條来來杨楊枫楓柜櫃标標栏欄树樹样樣档檔桧檜检檢椭橢楼樓榄欖榈櫚槛檻横橫橱櫥欢歡欧歐毡氈气氣汤湯没沒沥瀝泼潑洒灑浅淺浇澆润潤温溫游遊湿濕溅濺滚滾满滿灯燈炉爐点點烛燭烟煙烫燙热熱爷爺牵牽状狀独獨猎獵猫貓环環现現电電画畫盐鹽监監盖蓋盘盤着著码碼砖磚确確碍礙离離秋鞦种種积積称稱窝窩竖竪竞競笔筆笼籠筛篩简簡篓簍篮籃篱籬类類紧緊红紅约約级級纱紗纳納纸紙纹紋线線组組细細终終经經绒絨结結绕繞绘繪给給绣繡继繼绪緒续續绳繩维維绿綠缅緬编編缝縫缩縮网網翘翹胶膠脏髒脑腦脚腳脸臉艺藝节節苏蘇苹蘋荐薦萝蘿蓝藍虚虛蜡蠟装裝见見观觀视視览覽觉覺认認让讓议議记記许許设設访訪诉訴试試话話询詢语語说說请請读讀课課谁誰调調谢謝谷穀败敗质質贴貼贵貴跃躍车車轨軌转轉轮輪软軟轴軸轻輕载載较較辈輩辑輯边邊达達过過迈邁运運还還这這进進远遠连連适適选選邻鄰郁鬱采採里裡钟鐘钢鋼钥鑰钩鈎钵鉢铁鐵铅鉛铜銅铝鋁银銀铸鑄铺鋪链鏈销銷锅鍋错錯键鍵镖鏢镜鏡镶鑲长長门門闪閃闭閉问問间間闹鬧闻聞阁閣阅閱阔闊队隊阳陽阶階际際随隨隐隱难難雏雛雾霧静靜页頁顶頂须須颂頌预預颈頸颗顆题題颜顏风風飘飄飞飛饭飯饰飾饱飽饼餅马馬骑騎骤驟鱼魚鸟鳥鸡雞鸭鴨鹃鵑鹤鶴黄黃龙龍龟龜'
const words={"运动": "運動", "懒": "懶", "设置": "設定", "一只": "一隻", "自定连接器": "自訂連接器", "谷仓": "穀倉", "沙发": "沙發", "头发": "頭髮", "台灯": "檯燈", "台面": "檯面", "平台": "平台", "阳台": "陽台", "台阶": "台階", "柜台": "櫃檯", "了解": "了解", "面积": "面積", "布置": "佈置", "导出": "匯出", "保存链接": "存成連結", "链接": "連結", "默认": "預設", "材质": "材質", "清单": "清單", "烘焙": "烘焙", "搜索": "搜尋", "收藏": "收藏", "连线": "連線", "连接": "連接", "撤销": "復原", "重做": "重做", "俯视": "俯視", "打印": "列印", "里": "裡", "复制": "複製", "重复": "重複", "复古": "復古", "恢复": "恢復", "语言": "語言", "面条": "麵條", "为": "為", "着": "著", "墙面": "牆面", "墙": "牆", "周围": "周圍", "厘米": "公分", "加载": "載入", "用户": "使用者", "网络": "網路", "文件": "檔案", "信息": "資訊", "视图": "視角", "数据": "資料", "屏幕": "螢幕"}
const to=new Map(),back=new Map()
for (let i=0;i<pairs.length;i+=2) {to.set(pairs[i],pairs[i+1]);if (!back.has(pairs[i+1])) back.set(pairs[i+1],pairs[i])}
const split=new RegExp(Object.keys(words).sort((a,b)=>b.length-a.length).join('|')+'|[\u3400-\u9fff]','g')
export const hant=s=>String(s).replace(split,x=>words[x]??to.get(x)??x)
export const hans=s=>String(s).replace(/[\u3400-\u9fff]/g,x=>back.get(x)??x)

// Everything shown goes through one gate. What a person has typed into a field stays as it is.
export function traditional(root=document.body) {
  const names=['title','aria-label','placeholder']
  function change(n) {
    if (n.nodeType===3) {
      if (/^(SCRIPT|STYLE|TEXTAREA|OUTPUT|PRE|CODE)$/.test(n.parentNode?.nodeName) || n.parentNode?.closest?.('#agent-out,#agent-in,[data-raw]')) return
      const v=hant(n.data);if (v!==n.data) n.data=v
    } else if (n.nodeType===1) {
      for (const a of names) if (n.hasAttribute(a)) {const v=n.getAttribute(a),h=hant(v);if (h!==v) n.setAttribute(a,h)}
      for (const c of n.childNodes) change(c)
    }
  }
  change(root)
  const watch=new MutationObserver(list=>{for (const m of list) {if (m.type==='childList') m.addedNodes.forEach(change);else change(m.target)}})
  watch.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:names})
  return ()=>watch.disconnect()
}
