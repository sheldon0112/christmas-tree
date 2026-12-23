# 极光圣诞树

在极光和雪夜中点亮一棵由 36,000 颗松针粒子组成的圣诞树。移动鼠标可以旋转视角，点击画面可以放烟花，双手比心可以让树变成跳动的粒子爱心。

![极光圣诞树与冰湖倒影](docs/preview.jpg)

## 本地运行

推荐使用 Node.js 22 或更高版本和 npm。在项目根目录运行以下命令，然后打开 Vite 输出的本地地址。

```bash
npm ci
npm run dev
```

使用支持 WebGL 2 的浏览器。首次打开页面需要联网加载环境贴图和 MediaPipe 手势模型。页面会请求摄像头权限，手势识别在浏览器内运行。摄像头需要 localhost 或 HTTPS，拒绝授权后仍可通过按钮、鼠标或触屏操作。

## 操作

| 操作 | 效果 |
| --- | --- |
| 点击「点击点亮圣诞树」 | 聚合星光，镜头推进，首次点亮时播放八音盒音乐 |
| 握拳、张开手掌 | 聚合、散开 |
| 双手食指相接、拇指相接，或点击「爱心」 | 切换到粒子爱心，握拳或点击「圣诞树」恢复 |
| 鼠标移动、拖拽、单手左右移动 | 旋转视角 |
| 滚轮或双指缩放 | 调整观察距离 |
| 点击或轻触场景 | 绽放烟花 |
| 点击当前主题名 | 循环切换极光冰晶、鎏金圣诞、粉色初雪、紫夜星河和经典圣诞 |

点亮后静置 3 秒会隐藏控制栏。移动鼠标或轻触屏幕即可恢复。控制栏可开关音乐，「手势调试」可显示摄像头画面与手部关键点。

## 开发与构建

```bash
npm run lint
npm run build
npm run preview
```

构建结果位于 `dist/`，默认从站点根路径加载资源。

| 文件 | 主要内容 |
| --- | --- |
| [App.tsx](src/App.tsx) | 场景状态、树体、灯饰、相机与音乐 |
| [WinterScene.tsx](src/WinterScene.tsx) | 螺旋光带、极光、降雪、流星和倒影 |
| [StarDust.tsx](src/StarDust.tsx) | 指针拖尾和烟花 |
| [GestureController.tsx](src/GestureController.tsx) | 摄像头与 MediaPipe 手势识别 |
| [gestures.ts](src/gestures.ts) | 场景状态类型和双手比心判定 |
| [index.css](src/index.css) | 响应式布局与界面动画 |

## 来源与致谢

本项目基于 [moleculemmeng020425/christmas-tree](https://github.com/moleculemmeng020425/christmas-tree) 二次开发。原项目 README 标注 MIT License。此版本将照片装饰改为星光，增加了冬夜场景、主题切换、双手比心和音乐互动。

极光背景取自提供的 ASTRAL NOËL 参考页面。八音盒配乐由 OpenAI Sound 生成，提示音从配乐中截取。
