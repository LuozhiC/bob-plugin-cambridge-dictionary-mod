const fs = require("fs");
const path = require("path");
const AdmZip = require("adm-zip");
const { version } = require("./package.json");

const MAIN_JS_PATH = path.resolve(__dirname, "./dist/main.js");
const IDENTIFIER = "bob-plugin-cambridge-dictionary-mod";
const PLUGIN_NAME = `${IDENTIFIER}${version}.bobplugin`;
const ARTIFACT_PATH = path.resolve(__dirname, `./release/${PLUGIN_NAME}`);

const INFO_JSON = {
  identifier: IDENTIFIER,
  version: version,
  category: "translate",
  name: "剑桥词典中英文翻译（修改版）",
  author: "yaobinbin333（原作者），非官方修改版",
  homepage: "https://github.com/yaobinbin333/bob-plugin-cambridge-dictionary",
  minBobVersion: "0.8.0",
};

const isRelease = process.argv.includes("--release");

// 汇总实际打包进 main.js 的第三方库的许可声明
const thirdPartyLicenses = (metafile) => {
  const dirs = new Set();
  Object.keys(metafile.inputs).forEach((file) => {
    const match = file.match(/^.*node_modules\/(@[^/]+\/)?[^/]+/);
    match && dirs.add(match[0]);
  });
  return [...dirs]
    .sort()
    .map((dir) => {
      const root = path.resolve(__dirname, dir);
      const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf-8"));
      const author = typeof pkg.author === "object" ? pkg.author.name : pkg.author;
      const file = fs.readdirSync(root).find((name) => /^licen[cs]e/i.test(name));
      const text = file ? fs.readFileSync(path.join(root, file), "utf-8").trim() : "(该库的 npm 包未附带许可文件)";
      return `${pkg.name}@${pkg.version} - ${pkg.license}${author ? ` - ${author}` : ""}\n\n${text}`;
    })
    .join(`\n\n${"=".repeat(72)}\n\n`);
};

const createZip = ({ metafile }) => {
  const zip = new AdmZip();
  zip.addLocalFile(MAIN_JS_PATH);
  ["icon.png"].forEach((file) => {
    zip.addLocalFile(`./static/${file}`);
  });
  zip.addLocalFile(path.resolve(__dirname, "./LICENSE"));
  zip.addFile("THIRD_PARTY_LICENSES.txt", Buffer.from(thirdPartyLicenses(metafile)));
  zip.addFile("info.json", Buffer.from(JSON.stringify(INFO_JSON)));
  zip.writeZip(isRelease ? ARTIFACT_PATH : path.relative(__dirname, `./dist/${PLUGIN_NAME}`));
  console.log(new Date(), "Zip created");
};

require("esbuild")
  .build({
    entryPoints: ["./src/entry.ts"],
    bundle: true,
    platform: "node",
    target: "es2020",
    // translate 等入口函数由 Bob 按名字调用，不能摇掉，也不能用 minifyIdentifiers 改名
    treeShaking: false,
    minifySyntax: true,
    minifyWhitespace: true,
    metafile: true,
    outfile: MAIN_JS_PATH,
    watch: isRelease
      ? false
      : {
          onRebuild(error, result) {
            if (error) {
              console.error("watch build failed:", error);
            } else {
              console.log("watch build succeeded:", result);
              createZip(result);
            }
          },
        },
  })
  .then((result) => {
    createZip(result);
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
