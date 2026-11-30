# v2.3.0 验收记录

日期：2026-11-30。范围为鲜活城镇、海滨料理、街区装饰与东港编队。此记录区分机器检查、视觉评审与浏览器验证；远端部署以实际 Actions 结果为准。

## 单元回归与构建

| 检查 | 命令或范围 | 结果 |
|---|---|---|
| v2.3 回归 | `npm.cmd test` | 8/8 通过 |
| 经济与工坊旧回归 | `node tools/verify_economy_v2.mjs` | 8/8 通过 |
| 生产构建 | `npm.cmd run build` | 成功，0 警告 |
| 主入口预算 | `scripts/check-build-budget.mjs`，Node `gzipSync` 默认参数 | `index-mi89SeNr.js` 为 117.49 kB gzip，低于 120,000 bytes 门禁 |
| 懒加载门禁 | 构建 HTML 不得预加载料理、装饰面板、拍照及地图分块 | 通过；新面板 CSS 独立分块 |

新增 8 项测试覆盖以下行为。

1. v1、v4、v5 旧存档迁移到 v6，保留贝币、鱼护、图鉴、作物、菜地与已有经济/工坊状态，v6 二次载入幂等。
2. 料理尊重已预留的港仓库存；鱼选择无效或材料不足时不产生部分扣料。
3. 食物增益使用一个槽位替换，下一天清空；不能重复消费已经吃完的菜品。
4. 七位居民每日收取一次料理赠礼，达到门槛解锁可实际调制的鱼饵回礼。
5. 送餐委托跨晨保留，交付一次、发奖一次。
6. 装饰建设消耗一枚章；无效地块、重复建设和透支被拒绝，建成记录可持久化。
7. 东港使用已有船槽、解锁、停泊与航行状态，四个实际船槽可以同步更新。
8. 延迟面板在等待导入时可取消；导入失败后可重试。

原有 8 项测试包括固定商路利润、供需价格阻尼、PM 盈利暂停、生活水准、船舱上限、零破产救济、100 天闲置稳定性和 v2.2 工坊建设。上述测试均为实际执行结果。

## 四位居民 GLB

以 `art_pipeline/staging/v23_residents/<角色短名>/geometry.json`、`export.json`、`mesh_qa.json`、`rig_and_loops.json` 为机器证据，并回读公有 GLB。精确尺寸、三角面和文件字节数见[资产清单第九节](ART_ASSET_MANIFEST.md#九v230-鲜活城镇海滨料理与街区装扮2026-11-30)。

| 居民短名 | 三角面 | 骨数 | 网格错误/警告 | 绑定错误 | 循环检查 |
|---|---:|---:|---|---:|---|
| `exchange` | 3,970 | 7 | 0 / 0 | 0 | 4/4 通过 |
| `mayor` | 3,970 | 7 | 0 / 0 | 0 | 4/4 通过 |
| `harbormaster` | 3,970 | 7 | 0 / 0 | 0 | 4/4 通过 |
| `chef` | 3,970 | 7 | 0 / 0 | 0 | 4/4 通过 |

全员检查确认零非流形边、零退化面、零翻转绕序、零悬浮、零 Z-fighting、零未赋权顶点、零超过四骨影响的顶点，全部权重归一化。每个 GLB 内嵌一张 1024 × 1024 PNG，含实际变形蒙皮和四个动作，每个动作 21 条动画通道。

`Idle` 检查帧为 1–49、`Walk` 为 1–25、`Wave` 为 1–41、`Talk` 为 1–37。步行曲线端点已改为周期切线并重新导出。最终四人共 16 个动作的 `pops` 与 `hitches` 均为空数组。

绑定检查保留两项提醒。`npc_mayor_body` 约 1 个采样顶点、`npc_chef_body` 约 2 个采样顶点的左右权重不对称。角色带有不对称配饰与有机轮廓，此项作为人工评审保留项，不强制镜像；两份报告的 `pass = true`，不影响权重归一及四骨上限。

四份源工程为 `art_pipeline/blender/npc_{exchange,mayor,harbormaster,chef}_v23.blend`。多角度与动态姿态评审汇总见[居民评审板](../art_pipeline/staging/v23_residents/review.jpg)。

## 六款街区摆件

机器证据为 `art_pipeline/staging/v23_cooking_decor/working/decor_<名称>.json` 与 `decor_<名称>_qa.json`，采用仓库 `blender-asset-qa` 的 game 检查档。逐件公有 GLB 的索引三角面数均与源报告相同。

| 摆件 | 三角面 | 非流形 / 退化 / 绕序错误 | QA 错误 | 平面 n-gon 警告数量 | 其他警告 |
|---|---:|---|---:|---:|---|
| `decor_archway` | 2,172 | 0 / 0 / 0 | 0 | 24 | 地基 `z = -0.15` |
| `decor_fountain` | 2,132 | 0 / 0 / 0 | 0 | 32 | 地基 `z = -0.15` |
| `decor_bunting` | 1,500 | 0 / 0 / 0 | 0 | 38 | 地基 `z = -0.15` |
| `decor_clock_planter` | 2,120 | 0 / 0 / 0 | 0 | 46 | 6 对隐藏背对背装配面；地基 `z = -0.15` |
| `decor_blossom_tree` | 2,148 | 0 / 0 / 0 | 0 | 40 | 地基 `z = -0.15` |
| `decor_gazebo` | 1,852 | 0 / 0 / 0 | 0 | 100 | 地基 `z = -0.15` |

六份检查均 `pass = true`，`zfighting` 与 `floating` 为空。负地基是交接手册要求的 0.15 m 埋地裙边；总包围盒高度包括此埋地部分。平面 n-gon 保留在可编辑源工程中，GLB 导出时三角化。时钟花箱的 6 对隐藏背对背装配面仅是内部接触面的优化提示，未报告可见同向 Z-fighting，视觉评审后保留。上述警告没有被记为“零警告”。

彩旗、时钟花箱、花树与凉亭均保留独立 `Lamp_Glass` 网格，共用对应模型 1024 × 1024 水粉 AO 图集；拱门和喷泉无灯罩。烘焙 BaseColor 不含固定太阳投影，实时方向光由 Three.js 提供。六件 Roughness 均为 0.86，Metallic 均为 0。

白模源为 `art_pipeline/blender/stillwater_plaza_decor_whitebox.blend`，六件已打包纹理的烘焙工程归档至 `art_pipeline/blender/v23_plaza_decor/decor_*.blend`。正面、右侧、背面和 52° 俯视共 24 张彩色棚拍已经逐项视觉评审后导出，见[摆件四视角评审板](../art_pipeline/staging/v23_cooking_decor/decor_review.jpg)。

运行时代码将六模型合成三组双栏图集与 InstancedMesh，未建成基座使用另一组 InstancedMesh，因此装饰最多新增四个场景 Draw Call。灯罩发光合并在同一材质通道中，不额外创建 PointLight 或投影阴影通道；各地块使用独立碰撞数据。此为代码结构检查结论，整场景帧率不由此推定。

## 十二张料理图标

逐张用 Pillow 读取 `public/assets/icons/dishes/dish_*.png`，确认数量为 12，全部 256 × 256、模式 RGBA、Alpha 最值为 0 与 255。每张非透明包围盒距四边最少 20 px。精确命名对应 `src/data/cookingCatalog.js`；图标与 64 px 实际尺寸样张见[料理评审板](../art_pipeline/staging/v23_cooking_decor/dishes_review.jpg)。

## 浏览器与发布

Node 22 + 本机 Chrome 无头 WebGL 实际执行 `scripts/verify-v23-browser.mjs`。测试独立 Chrome 用户目录位于本项目 staging，HTTP 服务真实挂载 `dist/` 到 `/stillwater-lagoon/`，无需改游戏代码。

| 场景 | 资源请求 | GLB 请求 | Console / WebGL 错误 | 失败 HTTP | 破图 |
|---|---:|---:|---:|---:|---:|
| 从 v5 存档迁移、放置喷泉、推门入家、做两份三明治并享用一份、找小满对话领委托并赠送另一份、拍照/地图/商贸页 | 141 | 45 | 0 | 0 | 0 |
| 从存档恢复 8 处建成装饰及 4 艘解锁商船，巡视市集和东港 | 126 | 49 | 0 | 0 | 0 |

实际断言包含版本迁移到 6、旧鱼护八尾保留、非首屏面板未预加载、建设后装饰章 9→8、料理库存与当日步速增益写盘、小满显示已收礼、六件装饰 GLB 全量加载。请求清单保留于 `art_pipeline/staging/v23_browser/browser-{interactions,all-built}.json`，截图在同目录。相机平滑完成后拍摄，并人工查看广场、东港与居民赠礼截图。此轮检查不宣称全设备 60 FPS。

可复现命令为 `npm test`、`npm run test:economy`、`npm run build`、`npm run test:browser`、`npm run test:browser -- --built`。经济测试从原有本地 `tools/verify_economy_v2.mjs` 原样归档到 `scripts/verify-economy-v2.mjs`，以便干净 Git 检出和 Actions 直接执行。发布工作流在部署前执行两套回归和构建门禁。

本地 `.blend`、概念图和 staging 评审产物遵循现有 `.gitignore` 保留在 I 盘；运行时 GLB/PNG、制作脚本、数值测试与文档随 release 提交同步 GitHub。部署结果以此 release 对应的 [GitHub Actions](https://github.com/JosephKwok67/stillwater-lagoon/actions/workflows/deploy-pages.yml) 为准。
