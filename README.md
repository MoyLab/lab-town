# 实验室小镇

独立的静态像素小镇。打开 site/index.html 可以本地预览，也可以在仓库根目录运行 python -m http.server 8000，再访问 http://127.0.0.1:8000/site/。

- site/ 保存地图、素材、角色与活动演示。
- 地图编辑器的改动先保存在浏览器，导出的 JSON 可用于提交布局改动。
- 目前角色状态、成果、资源分享和活动使用演示数据。真实成员身份、状态文件校验和成员 Skill 将分批接入。

## GitHub Pages

在仓库的 Settings → Pages 将 Source 选为 GitHub Actions。合并到 main 后，工作流将 site/ 发布为站点。本地也可手动验证入口和工具链接。有关部署配置，参阅 https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages 。
