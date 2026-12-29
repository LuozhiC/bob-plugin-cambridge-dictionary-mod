# bob-plugin-cambridge-dictionary
bob-plugin剑桥词典翻译插件
文本翻译插件，只针对英文转中文

> 本项目是 [yaobinbin333/bob-plugin-cambridge-dictionary](https://github.com/yaobinbin333/bob-plugin-cambridge-dictionary) 的非官方修改版，原项目以 MIT 许可发布，版权声明见 [LICENSE](./LICENSE)。
> 词典内容版权归 Cambridge University Press & Assessment 所有，本插件与其无关联。
> 相比原版：修复若干查词错误，更换为更快的解析器，去除了使用统计上报。
# 核心亮点
1. 增加单词的英文解释
2. 增加单词例句
3. 无需配置，开箱即用

# 推荐使用方法
- 由于很多单词都有多个含义，中英文释义例句排列，所占位置太多，而且本词典需要网络请求访问速度一般比内置词典慢，放在前面的话，会有个内容从零加载出来的过程。且看英文解释一般是用来更好理解单词的，一般情况其他词典够用，使用频率较少。所以建议放在服务的最后一个，需要的时候再看。
# 使用截图
![example1](./static/example1.jpg)
1. 第一部分是发音，均来自剑桥词典
2. 第二部分是中英文解释，每个解释后面的例句都是对应前面的解释
3. 第三部分是所有含义的集合
# 如何使用
1. 安装bob软件
2. [点这里下载插件](https://github.com/LuozhiC/bob-plugin-cambridge-dictionary-mod/raw/main/release/bob-plugin-cambridge-dictionary-mod1.1.2.bobplugin)（也可以运行 `yarn install && node build.js --release` 自行构建，产物在 release 目录）
3. 双击下载好的文件即可安装
# 如何更新
本修改版不支持自动更新，请重新下载安装新版本。可与原版同时安装，互不影响。
