# 3D 互动惊喜小屋 (`birthday-house-3d`)

这是一个参考视频思路从零搭建的 **3D 互动式恋爱 / 生日探索小屋网页**（基于 `Vite + TypeScript + Three.js`）。你的爱人可以在网页里操控 Q 版 3D 小人自由走进门口花架、客厅、餐厨、卧室和书房，与家具互动、挑选花束、煮热饮、翻阅双页手绘绘本、找到藏起来的 3 份礼物，并在餐桌前点亮烛光、吹灭蜡烛完成生日许愿。

## 本地运行

```bash
npm install
npm run dev
```

启动后在浏览器访问终端打印的地址（默认 `http://127.0.0.1:5175`）。

## 个性化定制文案与礼物

1. **修改文案、花束、礼物与现实线索**：直接编辑 `public/config/house-config.json`：
   - `partnerName` / `senderName`：爱人称呼与署名
   - `gifts`：修改 3 份隐藏礼物的标题、告白文案和现实中找礼物的线索（`clue`）
   - `storybook`：修改 4 页绘本的文字和心情语录
   - `finale`：修改吹灭蜡烛后弹出的终章生日信
2. **替换绘本插画**：将你们的合照或自定义插画替换为 `public/storybook/page1.jpg` ~ `page4.jpg`（建议正方形比例，文件名保持一致）。

## 打包与分享部署

```bash
npm run build
```

打包产物位于 `dist/` 目录，可直接上传到 **Netlify Drop**、**Vercel** 或推送至个人 GitHub 仓库通过 **GitHub Pages / Netlify** 生成可分享网址发给对方。
