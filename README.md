# 锦鲤环湖赛 · Koi Pond Circuit

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/shuaic881-boop/makefun-koi-pond-circuit/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/shuaic881-boop/makefun-koi-pond-circuit/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

一局 3 圈的环湖竞速小游戏：开着蓝鲤赛车绕锦鲤湖跑 3 圈，和红、金、紫三条鲤鱼 AI 同场竞技，第一个冲线赢。

- **赛道一眼能认**：环湖椭圆赛道，中间是锦鲤湖（3 条锦鲤在游），红白路肩、黄色中线、黑白格冲线。
- **完整比赛**：3-2-1 倒计时、圈数、名次、时速、计时、最快圈、完赛成绩板、小地图。
- **玩法**：↑ / W 加速，↓ / S 刹车倒车，← → 转向，P 暂停，M 静音，R 重开。压过青色加速带提速，收集灯笼再加速，出赛道会减速，撞车会减速。
- **离线可玩**：纯静态文件，无网络请求，无外部资源。

## 本地试玩

```sh
node serve.ts
# 打开 http://localhost:8080
```

## 打包检查

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## 截图

`screenshots/` 里的 4 张图都是游戏自己代码跑出来的真实画面：开场、比赛中、冲线、完赛成绩板。

参赛：[make.fun · Make the best racing game](https://make.fun/bounty/best-racing-game-20261202-2000)
