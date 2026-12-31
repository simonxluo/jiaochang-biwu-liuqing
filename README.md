# 校场比武-刘青

[雨隙 Ⅸ · 破势](https://simonxluo.github.io/jiaochang-biwu-liuqing/?v=9.6) · [贴身抢攻](https://simonxluo.github.io/jiaochang-biwu-liuqing/?v=9.6#exchange) · [最后一合](https://simonxluo.github.io/jiaochang-biwu-liuqing/?v=9.6#ending) · [分镜手记](review.html) · [双屏对照](compare.html) · [原画设定集](artwork.zip)

![龙虎交锋](film/ix-4.jpg)

白衣师妹柳青佩着宗门的剑「剪水」下山。黑衣师姐刘晴横枪拦门。雨中终局，剑与枪各在其主，二人未分高下。

[高清原声](film/poshi-96.mp4) · [流畅版](film/poshi-96-lite.mp4) · [前作《疾渡》](film/jidu.mp4)

全长 30 秒，25 帧每秒。全部镜头由 MAGI 2.5 生成。中文原声，无字幕。

## 运行

网页为静态文件。在仓库根目录运行 `python3 -m http.server 8367 --bind 127.0.0.1` 即可预览。GitHub Pages 从 main 分支根目录发布。

题字采用 Ma Shan Zheng 字体子集，许可见 [SIL OFL 1.1](fonts/OFL.txt)。

## 网页播放与缓存

- 《破势》默认播放 1080p。节省流量或慢速移动网络下优先播放 540p，手动切换会记住选择。下载仍提供 1080p 原片。双屏对照使用分镜参考图，操作播放器时才请求两条视频。
- 支持 Service Worker 和 HTTP Range 的站点会复用已播放的 512 KiB 分块。正常网络下，主页面空闲时只预读首块。移动网络省流量模式下跳过预读。缓存由浏览器按可用空间保留，直接用本地文件打开也可正常播放。
- 更新视频时，运行 `stat -f '%z' film/*.mp4` 和 `shasum -a 256 film/*.mp4`，同步修改 `sw.js` 的长度和摘要前 12 位。更换静态图或脚本时，更新静态缓存版本和页面资源版本。缓存范围只覆盖当前项目。
