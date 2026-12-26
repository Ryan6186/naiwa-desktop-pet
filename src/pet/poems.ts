import type { MotivationPoem } from './types';

/**
 * 48 verified classic Chinese motivational poems (8 per scene x 6 scenes),
 * extracted for 100% offline desktop companion use.
 */
export const BUILTIN_POEMS: readonly MotivationPoem[] = [
  {
    "id": "morning_01",
    "line": "三更灯火五更鸡，正是男儿读书时。",
    "title": "《劝学》",
    "author": "颜真卿",
    "dynasty": "唐",
    "scene": "morning",
    "note": "趁早晨头脑最清明，先攻克今天最想拖延的一小块。"
  },
  {
    "id": "morning_02",
    "line": "盛年不重来，一日难再晨。",
    "title": "《杂诗十二首·其一》",
    "author": "陶渊明",
    "dynasty": "东晋",
    "scene": "morning",
    "note": "不必追求一蹴而就，用三分钟热身把今天先点亮。"
  },
  {
    "id": "morning_03",
    "line": "少壮不努力，老大徒伤悲。",
    "title": "《长歌行》",
    "author": "汉乐府",
    "dynasty": "汉",
    "scene": "morning",
    "note": "现在多理解一个概念，考前就能少熬一个通宵。"
  },
  {
    "id": "morning_04",
    "line": "劝君莫惜金缕衣，劝君惜取少年时。",
    "title": "《金缕衣》",
    "author": "杜秋娘",
    "dynasty": "唐",
    "scene": "morning",
    "note": "青春最值钱的是专注力，今天先试着专注五分钟。"
  },
  {
    "id": "morning_05",
    "line": "击石乃有火，不击元无烟。",
    "title": "《劝学》",
    "author": "孟郊",
    "dynasty": "唐",
    "scene": "morning",
    "note": "灵感往往在动笔之后才出现，先敲下第一行吧。"
  },
  {
    "id": "morning_06",
    "line": "欲穷千里目，更上一层楼。",
    "title": "《登鹳雀楼》",
    "author": "王之涣",
    "dynasty": "唐",
    "scene": "morning",
    "note": "每多弄懂一个原理，看整门课的视野就开阔一分。"
  },
  {
    "id": "morning_07",
    "line": "莫等闲、白了少年头，空悲切。",
    "title": "《满江红·写怀》",
    "author": "岳飞",
    "dynasty": "南宋",
    "scene": "morning",
    "note": "别把今天留给“待会儿”，现在打开书就是最好时机。"
  },
  {
    "id": "morning_08",
    "line": "少年心事当拏云，谁念幽寒坐呜呃。",
    "title": "《致酒行》",
    "author": "李贺",
    "dynasty": "唐",
    "scene": "morning",
    "note": "带着一点小目标出发，今天的每一步都会很有底气。"
  },
  {
    "id": "sprint_01",
    "line": "大鹏一日同风起，扶摇直上九万里。",
    "title": "《上李邕》",
    "author": "李白",
    "dynasty": "唐",
    "scene": "sprint",
    "note": "前期攒下的每一张卡片，都会在考场上托起你。"
  },
  {
    "id": "sprint_02",
    "line": "长风破浪会有时，直挂云帆济沧海。",
    "title": "《行路难·其一》",
    "author": "李白",
    "dynasty": "唐",
    "scene": "sprint",
    "note": "把高频错题逐个击破，考场发挥自然水到渠成。"
  },
  {
    "id": "sprint_03",
    "line": "会当凌绝顶，一览众山小。",
    "title": "《望岳》",
    "author": "杜甫",
    "dynasty": "唐",
    "scene": "sprint",
    "note": "把最难的那章硬骨头啃下来，后面全是下坡路。"
  },
  {
    "id": "sprint_04",
    "line": "不畏浮云遮望眼，自缘身在最高层。",
    "title": "《登飞来峰》",
    "author": "王安石",
    "dynasty": "北宋",
    "scene": "sprint",
    "note": "先抓考纲主干和必考题型，别被细枝末节吓住。"
  },
  {
    "id": "sprint_05",
    "line": "黄沙百战穿金甲，不破楼兰终不还。",
    "title": "《从军行七首·其四》",
    "author": "王昌龄",
    "dynasty": "唐",
    "scene": "sprint",
    "note": "冲刺阶段贵在精准，今天先清掉三道顽固错题。"
  },
  {
    "id": "sprint_06",
    "line": "春风得意马蹄疾，一日看尽长安花。",
    "title": "《登科后》",
    "author": "孟郊",
    "dynasty": "唐",
    "scene": "sprint",
    "note": "交卷合上笔的那一刻，你会感谢今天没偷懒的自己。"
  },
  {
    "id": "sprint_07",
    "line": "仰天大笑出门去，我辈岂是蓬蒿人。",
    "title": "《南陵别儿童入京》",
    "author": "李白",
    "dynasty": "唐",
    "scene": "sprint",
    "note": "自信来自刷透的真题，再复盘一遍核心公式就能稳赢。"
  },
  {
    "id": "sprint_08",
    "line": "天生我材必有用，千金散尽还复来。",
    "title": "《将进酒》",
    "author": "李白",
    "dynasty": "唐",
    "scene": "sprint",
    "note": "考前稳住心态就是一半胜算，把会做的分一分不丢。"
  },
  {
    "id": "calm_01",
    "line": "问渠那得清如许？为有源头活水来。",
    "title": "《观书有感二首·其一》",
    "author": "朱熹",
    "dynasty": "南宋",
    "scene": "calm",
    "note": "静下心把底层逻辑读透，比死记十遍结论更省力。"
  },
  {
    "id": "calm_02",
    "line": "非淡泊无以明志，非宁静无以致远。",
    "title": "《诫子书》",
    "author": "诸葛亮",
    "dynasty": "三国",
    "scene": "calm",
    "note": "手机先倒扣二十分钟，让思绪彻底沉进讲义里。"
  },
  {
    "id": "calm_03",
    "line": "旧书不厌百回读，熟读深思子自知。",
    "title": "《送安惇秀才失解西归》",
    "author": "苏轼",
    "dynasty": "北宋",
    "scene": "calm",
    "note": "第一遍看不懂很正常，再精读一遍往往豁然开朗。"
  },
  {
    "id": "calm_04",
    "line": "读书破万卷，下笔如有神。",
    "title": "《奉赠韦左丞丈二十二韵》",
    "author": "杜甫",
    "dynasty": "唐",
    "scene": "calm",
    "note": "慢下来把推导写完整，手感就是这样一点点养出来的。"
  },
  {
    "id": "calm_05",
    "line": "粗缯大布裹生涯，腹有诗书气自华。",
    "title": "《和董传留别》",
    "author": "苏轼",
    "dynasty": "北宋",
    "scene": "calm",
    "note": "沉下心吸收的知识，会悄悄变成你说话做事的底气。"
  },
  {
    "id": "calm_06",
    "line": "博观而约取，厚积而薄发。",
    "title": "《稼说送张琥》",
    "author": "苏轼",
    "dynasty": "北宋",
    "scene": "calm",
    "note": "把零散笔记提炼成几张精卡片，知识才真正属于你。"
  },
  {
    "id": "calm_07",
    "line": "心静即声淡，其间无古今。",
    "title": "《船夜援琴》",
    "author": "白居易",
    "dynasty": "唐",
    "scene": "calm",
    "note": "屏蔽掉外界催促，按自己的节奏慢慢消化这一节。"
  },
  {
    "id": "calm_08",
    "line": "不以物喜，不以己悲。",
    "title": "《岳阳楼记》",
    "author": "范仲淹",
    "dynasty": "北宋",
    "scene": "calm",
    "note": "不被一时的进度焦虑牵着走，专注做好眼前这一步。"
  },
  {
    "id": "resilience_01",
    "line": "千磨万击还坚劲，任尔东西南北风。",
    "title": "《竹石》",
    "author": "郑燮",
    "dynasty": "清",
    "scene": "resilience",
    "note": "做错题不是坏事，刚好帮你把考场上的雷提前排掉。"
  },
  {
    "id": "resilience_02",
    "line": "山重水复疑无路，柳暗花明又一村。",
    "title": "《游山西村》",
    "author": "陆游",
    "dynasty": "南宋",
    "scene": "resilience",
    "note": "卡壳处换个视角或看一步提示，思路马上就能打通。"
  },
  {
    "id": "resilience_03",
    "line": "沉舟侧畔千帆过，病树前头万木春。",
    "title": "《酬乐天扬州初逢席上见赠》",
    "author": "刘禹锡",
    "dynasty": "唐",
    "scene": "resilience",
    "note": "一次发挥失常算不了什么，复盘完立刻开启下一回合。"
  },
  {
    "id": "resilience_04",
    "line": "竹杖芒鞋轻胜马，谁怕？一蓑烟雨任平生。",
    "title": "《定风波·莫听穿林打叶声》",
    "author": "苏轼",
    "dynasty": "北宋",
    "scene": "resilience",
    "note": "错两道题别垂头丧气，保持松弛感反而记得更牢。"
  },
  {
    "id": "resilience_05",
    "line": "江东子弟多才俊，卷土重来未可知。",
    "title": "《题乌江亭》",
    "author": "杜牧",
    "dynasty": "唐",
    "scene": "resilience",
    "note": "今天没做对的题，放进错题本过两天照样轻松拿下。"
  },
  {
    "id": "resilience_06",
    "line": "千淘万漉虽辛苦，吹尽狂沙始到金。",
    "title": "《浪淘沙九首·其八》",
    "author": "刘禹锡",
    "dynasty": "唐",
    "scene": "resilience",
    "note": "反复订正虽然费劲，但留下的都是真正提分的干货。"
  },
  {
    "id": "resilience_07",
    "line": "穷且益坚，不坠青云之志。",
    "title": "《滕王阁序》",
    "author": "王勃",
    "dynasty": "唐",
    "scene": "resilience",
    "note": "哪怕进度落后一点，只要继续往前走就永远来得及。"
  },
  {
    "id": "resilience_08",
    "line": "不是一番寒彻骨，争得梅花扑鼻香。",
    "title": "《上堂开示颂》",
    "author": "黄檗禅师",
    "dynasty": "唐",
    "scene": "resilience",
    "note": "咬牙啃懂最绕的推导时，成长就在此刻悄悄发生。"
  },
  {
    "id": "persist_01",
    "line": "不积跬步，无以至千里；不积小流，无以成江海。",
    "title": "《劝学》",
    "author": "荀子",
    "dynasty": "战国",
    "scene": "persist",
    "note": "每天哪怕只学十分钟，连续三十天也会惊艳自己。"
  },
  {
    "id": "persist_02",
    "line": "锲而舍之，朽木不折；锲而不舍，金石可镂。",
    "title": "《劝学》",
    "author": "荀子",
    "dynasty": "战国",
    "scene": "persist",
    "note": "连击的意义不在完美，而在每次断开后依然回来。"
  },
  {
    "id": "persist_03",
    "line": "纸上得来终觉浅，绝知此事要躬行。",
    "title": "《冬夜读书示子聿》",
    "author": "陆游",
    "dynasty": "南宋",
    "scene": "persist",
    "note": "看懂讲义后顺手做两道题，主动提取比单看记得更牢。"
  },
  {
    "id": "persist_04",
    "line": "路漫漫其修远兮，吾将上下而求索。",
    "title": "《离骚》",
    "author": "屈原",
    "dynasty": "战国",
    "scene": "persist",
    "note": "把大目标拆成每天一个微小打卡，长路也能走轻松。"
  },
  {
    "id": "persist_05",
    "line": "天行健，君子以自强不息。",
    "title": "《周易·乾卦》",
    "author": "佚名",
    "dynasty": "先秦",
    "scene": "persist",
    "note": "像日出日落一样保持小小节律，进步会自然累加。"
  },
  {
    "id": "persist_06",
    "line": "众里寻他千百度。蓦然回首，那人却在，灯火阑珊处。",
    "title": "《青玉案·元夕》",
    "author": "辛弃疾",
    "dynasty": "南宋",
    "scene": "persist",
    "note": "坚持钻研久了，某个瞬间忽然就能把知识点全串起来。"
  },
  {
    "id": "persist_07",
    "line": "合抱之木，生于毫末；九层之台，起于累土。",
    "title": "《道德经》",
    "author": "老子",
    "dynasty": "春秋",
    "scene": "persist",
    "note": "今天点亮的热力图小方块，正在垒起你的知识高台。"
  },
  {
    "id": "persist_08",
    "line": "臣心一片磁针石，不指南方不肯休。",
    "title": "《扬子江》",
    "author": "文天祥",
    "dynasty": "南宋",
    "scene": "persist",
    "note": "认准这学期想拿下的目标，稳稳推进不偏航。"
  },
  {
    "id": "night_01",
    "line": "莫愁前路无知己，天下谁人不识君。",
    "title": "《别董大二首·其一》",
    "author": "高适",
    "dynasty": "唐",
    "scene": "night",
    "note": "深夜挑灯并不孤单，收完这一页就早点休息吧。"
  },
  {
    "id": "night_02",
    "line": "且将新火试新茶。诗酒趁年华。",
    "title": "《望江南·超然台作》",
    "author": "苏轼",
    "dynasty": "北宋",
    "scene": "night",
    "note": "今晚学完就给自己泡杯热饮，劳逸结合才走得远。"
  },
  {
    "id": "night_03",
    "line": "醉后不知天在水，满船清梦压星河。",
    "title": "《题龙阳县青草湖》",
    "author": "唐温如",
    "dynasty": "元",
    "scene": "night",
    "note": "夜深了别硬熬，好睡眠能帮大脑把知识悄悄固化。"
  },
  {
    "id": "night_04",
    "line": "随风潜入夜，润物细无声。",
    "title": "《春夜喜雨》",
    "author": "杜甫",
    "dynasty": "唐",
    "scene": "night",
    "note": "今晚读过的每行笔记，都会在睡梦里悄悄沉淀。"
  },
  {
    "id": "night_05",
    "line": "海上生明月，天涯共此时。",
    "title": "《望月怀远》",
    "author": "张九龄",
    "dynasty": "唐",
    "scene": "night",
    "note": "此刻还有无数同龄人在努力，打卡完就安心睡吧。"
  },
  {
    "id": "night_06",
    "line": "行到水穷处，坐看云起时。",
    "title": "《终南别业》",
    "author": "王维",
    "dynasty": "唐",
    "scene": "night",
    "note": "学累了就合上书放空一会，明天醒来思路更清澈。"
  },
  {
    "id": "night_07",
    "line": "人生如逆旅，我亦是行人。",
    "title": "《临江仙·送钱穆父》",
    "author": "苏轼",
    "dynasty": "北宋",
    "scene": "night",
    "note": "夜晚不必苛求完美，给今天辛苦的自己点个赞。"
  },
  {
    "id": "night_08",
    "line": "长风万里送秋雁，对此可以酣高楼。",
    "title": "《宣州谢朓楼饯别校书叔云》",
    "author": "李白",
    "dynasty": "唐",
    "scene": "night",
    "note": "完成今晚最后一张复盘卡，痛快合上电脑去休息。"
  }
] as const;
