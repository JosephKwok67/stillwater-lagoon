# 《钓鱼大冒险 · 静水群岛》四档终极美术与精修渲染总工单（Codex `gpt-6.2-sol` + Image 2.5）

> **致 Codex**：本项目坚持 **《动物森友会》× 吉卜力水粉手绘绘本画风**（暖手绘纸感、柔和轮廓线、低对比治愈彩度、哑光无写实塑料反光）。
> 本总工单已完成全量磁盘查重，**100% 零重复**（已剔除既有 35 鱼、22 商品、6 港徽、12 料理、4 宪章、4 庆典、18 生态动物、Batch B 换装船漆、Batch C 剧情插画信物、Batch D 4 远洋居民六视图及中性立绘）。
> 所有落盘路径均严格在 `I:\antigravity cli\钓鱼大冒险\art_pipeline\concepts\` 下（不触碰 `src/` 与 `public/`），**每个文件名已与游戏源码 ID 100% 对齐**，出图完成后请逐批回读校验尺寸、透明底（RGBA）或无缝边缘，并追加记录至根目录 `美术日志.md`。

---

## 全局铁律（务必逐条执行）
1. **图标类（Transparent RGBA PNG）**：必须真正透明背景（无棋盘格假透明、无白框、无裁边，四边留白 8–12%），居中构图、粗细一致的暖深棕水彩勾线（`#4A3526`），确保缩到 `48px–64px` 依然剪影清晰；每批结束后输出一张深浅双底缩略图复审板至 `art_pipeline/staging/art_pack_deluxe/` 并回读确认无白边。
2. **无缝材质类（Seamless Tileable RGB PNG）**：`1024×1024`，严格四方连续无缝平铺（top-to-bottom 与 left-to-right 纹理边缘无接缝），俯视垂直无透视畸变，均匀柔漫射光照（严禁强烈方向性高光或大块暗斑导致平铺出现网格感）。
3. **过绘精修与海报类（RGB PNG）**：参考我们实拍的 `art_pipeline/promo_video/preview_frames/preview_shot{1..4}_*.jpg` 对应构图，保留建筑位置与岛屿拓扑，升维为宫崎骏动画电影剧照级水粉光影质感，**严禁出现任何 UI 文字或按钮**。
4. **地标六视图类（1536×1024 RGB PNG）**：沿用既有六视图规范（正/背/左/右/顶/底或细节条 + 色卡，近白浅暖底 `#F8F6F0`），方便后续 Blender 5.3 / Tripo 3D 建模对齐。

---

## 第一档：全游戏 100% 零 Emoji 绘本 UI 终极补完包（共 61 张）

### 1A. 家园 16 件手作家具水彩图标（16 枚 · `256×256` 透明底 RGBA）
- **输出目录**：`art_pipeline/concepts/icons_deluxe/furniture/`
- 统一 3/4 俯视视角（动森家具图标构图），暖手作木纹与织物水彩笔触：
  1. `furn_oak_table.png` — 橡木圆茶桌（蜂蜜橡木圆桌面 + 粗实弧形木腿 + 桌上小陶瓷茶杯）
  2. `furn_rattan_chair.png` — 藤编海风椅（暖米色编织藤背椅 + 淡蓝条纹软坐垫）
  3. `furn_tea_cabinet.png` — 海蓝餐边柜（海雾蓝木漆餐边柜 + 玻璃门内摆茶具罐）
  4. `furn_stool_pair.png` — 原木矮圆凳（一高一矮两张手工削圆原木小凳）
  5. `furn_woven_rug.png` — 暖橙织花圆毯（手织暖橙/奶油/松石绿同心波纹圆地毯）
  6. `furn_sea_rug.png` — 海雾蓝编织长毯（海浪条纹编织长方形地毯 + 两侧白流苏）
  7. `furn_hearth_stove.png` — 红砖迷你暖炉（圆顶红砖小壁炉 + 暖橙炉火微光 + 铜烟管）
  8. `furn_plush_sofa.png` — 奶油格纹双人沙发（圆润奶油白布艺双人沙发 + 红格抱枕）
  9. `furn_bookshelf.png` — 原木博物书架（塞满彩色绘本、贝壳与小海螺瓶的橡木书架）
  10. `furn_astrolabe_desk.png` — 航海星盘书桌（旧木书写桌 + 摊开羊皮纸海图 + 黄铜星盘与鹅毛笔）
  11. `furn_ship_bottle.png` — 瓶中双桅船展架（红木支架托着透明玻璃瓶，瓶内红壳白帆双桅船）
  12. `furn_globe_stand.png` — 群岛黄铜地球仪（旧羊皮纸彩绘海图球体 + 黄铜半圆经纬环木座）
  13. `furn_shell_lamp.png` — 贝壳暖光落地灯（纤细蜂蜜木灯杆 + 扇贝造型透出暖黄柔光灯罩）
  14. `furn_monstera_pot.png` — 龟背竹陶盆栽（红陶土盆 + 翠绿开裂大龟背竹叶）
  15. `furn_sakura_bonsai.png` — 海樱盆景木座（青釉浅盆盛着一株枝干苍劲、满树粉樱的微型海樱盆景）
  16. `furn_tea_trolley.png` — 海风下午茶推车（带铜滚轮的双层木茶车，上摆草莓蛋糕、茶壶与花杯）

### 1B. 商贸 PM3 顶级匠品（4 枚）+ 船坞改装（6 枚）+ 渔船（2 枚）+ 总管徽章（2 枚）+ 主帆纹章（6 枚）（共 20 枚 · `256×256` 透明底 RGBA）
- **输出目录**：
  - `art_pipeline/concepts/icons_deluxe/goods/`（4 枚）：
    1. `pm3_truffle_chowder.png` — 金罐海鲜浓汤礼盒（系着珊瑚红丝带的烫金陶瓷汤罐 + 迷迭香叶）
    2. `pm3_starlight_liqueur.png` — 星露月光莓果酿（圆肚磨砂玻璃瓶内盛淡蓝星光莓酒 + 木塞火漆）
    3. `pm3_mother_of_pearl_spyglass.png` — 贝母镶嵌航海镜（三节黄铜望远镜筒身镶嵌虹彩珍珠母贝花纹）
    4. `pm3_masterwork_rigging.png` — 精编远洋抗风索具（双股桐油金棕麻缆盘卷 + 精锻黄铜滑轮钩）
  - `art_pipeline/concepts/icons_deluxe/fleet/`（10 枚）：
    5. `sail_linen_spinnaker.png` — 亚麻顺风球帆（鼓风饱满的暖白亚麻三角球帆 + 海蓝边线）
    6. `sail_trimmed_gaff.png` — 精工斜桁主帆（木质斜桁配硬挺条纹奶油主帆与铜扣）
    7. `sail_starlight_silk.png` — 星海丝绸翼帆（淡青星辉丝绸主帆，帆角绣金色星辰线）
    8. `hold_ice_box.png` — 碎冰保鲜货舱（敞口橡木箱装满晶莹碎冰块与银蓝鲜鱼）
    9. `hold_shock_rack.png` — 减震稳重货架（带麻绳缓冲绑带的坚固木框架，稳妥固定瓷罐与矿箱）
    10. `hold_wake_net.png` — 尾流轻曳拖网（编织细腻的青绿渔网 + 软木浮子 + 挂着几尾银鱼）
    11. `f1_trawler.png` — 浅湾拖网艇（小巧圆润的海松绿涂装木质拖网渔艇，带船尾吊杆与鱼筐）
    12. `f2_coldchain.png` — 远洋冷链船（蓝白船壳厚实远洋渔船，甲板带霜蓝冷链舱与高桅灯）
    13. `steward_farmCraft.png` — 田园工坊总管徽章（戴草编遮阳帽、手持麦穗与账夹的温柔工坊管家圆徽）
    14. `steward_maritime.png` — 海务大副徽章（戴海军软帽、手持罗盘与航线卷的干练海务大副圆徽）
  - `art_pipeline/concepts/icons_deluxe/crests/`（6 枚，对称盾徽/圆形水彩帆徽风格）：
    15. `crest_stillwater_wave.png` — 静水碧波徽（青绿双浪环抱暖金太阳）
    16. `crest_sakura_petal.png` — 海樱落瓣徽（五瓣粉樱配奶油水波纹）
    17. `crest_coral_sun.png` — 珊瑚暖阳徽（珊瑚红枝丫托起金色朝阳）
    18. `crest_whitecliff_anchor.png` — 白崖铁锚徽（石板蓝坚毅海锚缠绕金绳）
    19. `crest_royal_star.png` — 王都星盘徽（靛紫黄铜八芒星盘与橄榄枝）
    20. `crest_aurora_whale.png` — 极光蓝鲸徽（深海蓝鲸跃过翡翠极光丝带）

### 1C. `v3.3` 主角衣橱 & 划艇船漆卡（8 枚 `256×256` RGBA）+ 主角换装头像（3 张 `512×512` RGBA）
- **参考**：严格匹配你已完成的 `art_pipeline/concepts/outfits/` 三套换装与 `art_pipeline/concepts/props/rowboat_paints_v33_study.png` 配色！
- **输出目录**：`art_pipeline/concepts/icons_deluxe/cosmetics/`
  1. `outfit_straw_denim.png` — 经典草帽牛仔背带装（衣架/套装图标）
  2. `outfit_spring_scarf.png` — 春樱围巾装（右侧粉樱草帽 + 左偏浅粉条纹围巾 + 淡青针织衫）
  3. `outfit_summer_vest.png` — 夏港帆布背心装（透气草帽 + 暖米多袋帆布背心 + 左胸小鱼徽章）
  4. `outfit_winter_cloak.png` — 冬灯短斗篷装（毛绒镶边暖红/深蓝海滨短斗篷 + 铜扣）
  5. `paint_coral_wood.png` — 珊瑚红包边蜜木漆（小木划艇斜俯缩略图标 + 漆刷色块）
  6. `paint_pine_green.png` — 海松绿船漆（海松绿船壳 + 奶油白内舱甲板小艇图标）
  7. `paint_mist_indigo.png` — 晨雾靛蓝船漆（晨雾靛蓝船壳 + 暖木边条小艇图标）
  8. `paint_wheat_cream.png` — 麦金奶油船漆（麦金奶油船壳 + 蜜木座板小艇图标）
- **输出目录**：`art_pipeline/concepts/portraits_player_outfits/`（`512×512` 透明底半身头像，风格/头部比例严格对齐现有 `public/assets/portraits/player/neutral.png`）：
  9. `player_spring_scarf.png` — 主角穿春樱围巾装微笑半身头像
  10. `player_summer_vest.png` — 主角穿夏港帆布背心装元气微笑半身头像
  11. `player_winter_cloak.png` — 主角穿冬灯短斗篷装温暖微笑半身头像

### 1D. 《静水全成就手账》6 大章节纹章 + 3 枚海域祝福徽标（9 枚 · `256×256` 透明底 RGBA）
- **输出目录**：`art_pipeline/concepts/icons_deluxe/achievements/`
  1. `chap_fishing.png` — 垂钓与图鉴（青绿釉面圆章：交叉竹竿与跃起锦鲤）
  2. `chap_life.png` — 菜地、料理与家园（暖绿釉面圆章：金麦穗、红顶小屋与木汤勺）
  3. `chap_industry.png` — 工坊、干船坞与三礁（陶红釉面圆章：风车叶片、船坞齿轮与海礁）
  4. `chap_maritime.png` — 舰队、改装与远洋（海蓝釉面圆章：满帆双桅船与罗盘）
  5. `chap_guilds.png` — 酒馆、商馆与总管（紫金釉面圆章：商馆火漆印、羽毛笔与热茶杯）
  6. `chap_community.png` — 邻里、四季与传奇（珊瑚金圆章：四季花叶环绕红心灯塔）
  7. `blessing_calm_tides.png` — 顺风清潮祝福（青蓝海风卷浪护符徽章）
  8. `blessing_golden_crown.png` — 王冠大物眷顾（闪耀小金冠环绕游鱼的鎏金徽章）
  9. `blessing_abundant_harvest.png` — 海风丰饶祝福（翠绿海草嫩芽与星光水滴徽章）

### 1E. 四季早安明信片水彩抬头画（4 张 · `1024×420` RGB）+ 静水主岛羊皮纸全图（1 张 · `1536×1024` RGB）
- **输出目录**：`art_pipeline/concepts/ui_deluxe/`
  1. `postcard_spring.png` — 春·海樱季早安明信片横幅（淡粉樱瓣飘过南湾红顶小屋与碧蓝浅海，柔和晨光，无文字）
  2. `postcard_summer.png` — 夏·碧海季早安明信片横幅（积雨云蓝天、东港双桅帆船扬帆与悬崖红白灯塔，无文字）
  3. `postcard_autumn.png` — 秋·金穗季早安明信片横幅（暖金夕阳下的西谷旋转风车、红枫林与金色麦浪梯田，无文字）
  4. `postcard_winter.png` — 冬·暖灯季早安明信片横幅（飘雪暮色中泛起暖黄灯火的渔村海岸、雪覆双峰与灯塔光束，无文字）
  5. `stillwater_island_map.png` — **静水主岛手绘羊皮纸全图（`1536×1024`，无任何文字标签，文字由游戏程序叠加）**：严格与 `public/assets/ui/archipelago_trade_map.png` 同绘本羊皮纸水彩画风！准确绘制：下方新月形碧蓝**南湾泻湖**（左侧渔市、中央红顶小屋、右侧红白灯塔）、中央**石板市集广场与大钟楼**、左侧西部**四层金黄梯田与风车**、右侧东部**深水商港与双桅船干船坞**、上方北部**双峰翠绿松林**，以及外海三座小礁岛（西杉木礁、东北白石礁、东南贝珠礁）。

---

## 第二档：3D 场景直用吉卜力手绘无缝 PBR 材质贴图包（6 张 · `1024×1024` Seamless Tileable RGB PNG）

- **输出目录**：`art_pipeline/concepts/textures_pbr_v33/`
- **硬性要求**：正交垂直向下视角（Top-down Orthographic），零透视畸变，四边严格无缝连续平铺，均匀柔和漫射光（无大块阴影偏移）：
  1. `tex_cobble_plaza.png` — 暖灰与浅米色手工圆润鹅卵石路面，缝隙点缀极少量温柔浅绿青苔与细沙，吉卜力水粉笔触。
  2. `tex_timber_pier.png` — 水平排列的晒旧蜂蜜木与浅胡桃木栈桥宽木板，柔和木纹、细缝与圆润暗铜铆钉。
  3. `tex_sand_shore.png` — 温暖奶油金色细沙滩，柔和风波浅纹与极细小的淡白贝壳碎粒。
  4. `tex_roof_terracotta.png` — 整齐叠压的手绘地中海/吉卜力暖陶土红瓦片，每片带有微妙暖橙与砖红水彩明暗变化。
  5. `tex_stone_wall.png` — 错缝砌筑的暖米与青灰海滨花岗岩墙石，柔和圆角与温暖砂浆缝。
  6. `tex_water_caustics.png` — 黑底纯白/淡青柔和手绘水面焦散光网（无缝平铺，用于海底叠加 Shader 增亮）。

---

## 第三档：电影级 Key Art 宣传主视觉 + 4 张实机四季过绘精修渲染（5 张 · `1536×864` 16:9 RGB PNG）

- **输出目录**：`art_pipeline/concepts/key_art/`
- **无任何文字与 UI**：
  1. `key_art_stillwater_hero.png` — **《钓鱼大冒险 · 静水群岛》电影海报级主视觉**：俯仰结合的吉卜力大广角，前景清澈碧蓝珊瑚泻湖上草帽主角与棕色陪伴小狗划着红漆木艇抛竿垂钓，水下隐约可见绿海龟、珊瑚与银鱼群；中景展开南湾渔市、红顶小屋、绣球花长廊与悬崖灯塔；远景错落可见西谷风车、东港扬帆双桅商船与苍翠双峰，上方 25% 留出温暖奶油积云晴空用于后续排版标题。
  2. `paintover_01_spring_lagoon.png` — **必读参考图** `art_pipeline/promo_video/preview_frames/preview_shot1_spring.jpg`：严格保持实机镜头建筑构图与比例，以宫崎骏《悬崖上的金鱼姬》× 动森水粉手绘电影剧照品质重绘升维（增强水面手绘高光、细腻草叶、樱花飘瓣与柔和空气透视）。
  3. `paintover_02_summer_harbor.png` — **必读参考图** `art_pipeline/promo_video/preview_frames/preview_shot2_summer.jpg`：保持东港干船坞、双桅商船、熏鱼坊与海湾构图，升维为盛夏碧海手绘水彩电影剧照。
  4. `paintover_03_autumn_windmill.png` — **必读参考图** `art_pipeline/promo_video/preview_frames/preview_shot3_autumn.jpg`：保持秋日落日西谷风车、烘焙坊炊烟与四层金黄麦田构图，升维为暖琥珀夕阳手绘电影剧照。
  5. `paintover_04_winter_panorama.png` — **必读参考图** `art_pipeline/promo_video/preview_frames/preview_shot4_winter.jpg`：保持雪覆双峰、全岛暖灯渔村与南湾新月碧海全景构图，升维为治愈冬雪星暮电影剧照。

---

## 第四档：`v4.0` 多岛远洋大版本前置美术储备（共 16 张）

### 4A. 4 位 `v4.0` 远洋居民表情立绘补全（8 张 · `512×512` 透明底 RGBA）
- **参考**：严格保持与 `art_pipeline/concepts/characters_v4_preview/<npcId>/r01/portrait_neutral.png` 完全一致的五官、发色、服饰与道具细节！
- **输出目录**（直接落入各自 `r01/` 目录）：
  1. `characters_v4_preview/npc_naturalist/r01/portrait_happy.png`（海洋博物学家：翻开写生本眉眼弯笑）
  2. `characters_v4_preview/npc_naturalist/r01/portrait_thinking.png`（海洋博物学家：轻抵笔杆低头思索）
  3. `characters_v4_preview/npc_shipwright/r01/portrait_happy.png`（白崖船匠：爽朗大笑扶着船肋尺）
  4. `characters_v4_preview/npc_shipwright/r01/portrait_thinking.png`（白崖船匠：眯眼测风向与木缝）
  5. `characters_v4_preview/npc_spice_merchant/r01/portrait_happy.png`（珊瑚香料商女：轻托香囊微笑）
  6. `characters_v4_preview/npc_spice_merchant/r01/portrait_surprised.png`（珊瑚香料商女：闻到奇香惊喜睁眼）
  7. `characters_v4_preview/npc_aurora_observer/r01/portrait_happy.png`（极光观测员：仰望极光温柔浅笑）
  8. `characters_v4_preview/npc_aurora_observer/r01/portrait_surprised.png`（极光观测员：望见雾夜亮灯惊喜微惊）

### 4B. 4 座可登陆远洋外岛全貌氛围概念渲染（4 张）+ 核心地标建筑六视图母板（4 张）（共 8 张 · `1536×1024` RGB PNG）
- **输出目录**：`art_pipeline/concepts/islands_v4/`
  1. `island_coral_port_vista.png` — **珊瑚香料港全景氛围渲染**：暖橙粉珊瑚浅礁、梯级暖白石阶港镇、满布香料彩布棚与南风帆船。
  2. `landmark_coral_spice_pavilion_sixview.png` — 珊瑚香料市集亭六视图（红陶圆拱、彩布遮阳篷、香料陶罐柜台与铜秤）。
  3. `island_whitecliff_vista.png` — **白崖矿石岛全景氛围渲染**：壮阔白垩海崖、悬崖木质轨道与海风造船港湾。
  4. `landmark_whitecliff_shipway_sixview.png` — 白崖悬崖造船台塔楼六视图（厚重花岗岩基座、巨木龙骨船台与滑轮吊塔）。
  5. `island_jade_glaze_vista.png` — **南洋琉璃群岛全景氛围渲染**：翡翠碧水环礁、青瓷窑火村落与高山兰茶梯田。
  6. `landmark_jade_dragon_kiln_sixview.png` — 南洋青瓷龙窑工坊六视图（依坡阶梯砖窑、青釉瓷瓶晾晒架与竹檐茶亭）。
  7. `island_frost_fjord_vista.png` — **霜雾极光峡湾全景氛围渲染**：蓝白冰川松林峡湾、暖光木屋港口与天空翡翠紫极光带。
  8. `landmark_aurora_observatory_sixview.png` — 霜雾极光木制观星台六视图（八角厚木瞭望塔、黄铜穹顶望远窗与暖黄防风灯栏）。

---

## 交付自检清单（完成后自动写入 `美术日志.md`）
- [ ] 第一档 61 张（全部透明图标做 64px 深浅双底缩略图复审板，确认无白边、无截断）；
- [ ] 第二档 6 张 `1024×1024` 无缝贴图做 2×2 平铺预览验证板确认零接缝；
- [ ] 第三档 5 张 16:9 电影级 Key Art 与四季过绘精修回读确认零 UI、零畸变；
- [ ] 第四档 16 张表情立绘与 4 岛建筑六视图回读一致性确认；
- [ ] 全量路径与自检结论追加写入 `I:\antigravity cli\钓鱼大冒险\美术日志.md`。
