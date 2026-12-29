import * as Bob from "@bob-plug/core";
// slim 版只含 htmlparser2，比默认的 parse5 快且体积小；该路径在 cheerio 1.0.0 正式版中已变更，故锁定版本
import { load, Cheerio, AnyNode } from 'cheerio/lib/slim';
import { Part, Phonetic } from './helper/types';

const baseUrl = 'https://dictionary.cambridge.org';

/**
 *
 * @param {object} query
 * @param {string} query.detectFrom = en; 一定不是 auto
 * @param {string} query.detectTo = "zh-Hans" 一定不是 auto
 * @param {string} query.from = auto 可能是 auto
 * @param {string} query.to = auto 可能是 auto
 * @param {string} query.text = "string"
 * @param {*} completion
 */
function translate(query, completion) {
    const words = (query.text || '').split(/[\s/]+/).filter(Boolean);
    if (query.detectFrom !== 'en' || !words.length || words.length > 3) {
        completeWithError(completion, 'notFound');
        return;
    }
    const text = encodeURIComponent(words.join("-"));
    Bob.api.$http.get({
        url: `${baseUrl}/zhs/%E8%AF%8D%E5%85%B8/%E8%8B%B1%E8%AF%AD-%E6%B1%89%E8%AF%AD-%E7%AE%80%E4%BD%93/${text}`,
        handler: (res) => {
            const statusCode = res.response?.statusCode;
            // 404 页面里带有示例词条，不能拿去解析
            if (statusCode === 404) {
                completeWithError(completion, 'notFound');
                return;
            }
            if (res.error || typeof res.data !== 'string') {
                completeWithError(completion, 'network', res.error?.localizedDescription || '网络请求失败');
                return;
            }
            if (statusCode >= 400) {
                completeWithError(completion, 'api', `剑桥词典返回异常状态码 ${statusCode}`);
                return;
            }
            let result;
            try {
                result = parse(res.data);
            } catch (e) {
                Bob.api.$log.error(`parse error: ${e}`);
                completeWithError(completion, 'api', '页面解析失败');
                return;
            }
            if (result) {
                completion({ result });
            } else {
                completeWithError(completion, 'notFound');
            }
        }
    });
}
const completeWithError = (completion, type: string, message?: string) => {
    completion({ error: { type, message } });
}
const addMap = (map: Map<string, string[]>, key: string ,value: string) => {
    if (map.has(key)) {
        map.get(key)?.push(value);
    }else {
        map.set(key, [value]);
    }
}
const mapToParts = (map: Map<string, string[]>) => {
    const parts: Part[] = [];
    map.forEach((value, key) => {
        parts.push({
            part: key,
            means: value
        })
    })
    return parts;
}
// 普通词条、习语、短语三种词条容器
const ENTRY_SELECTOR = '.entry-body__el, .idiom-block, .phrase-di-block';

// 解析词典页面，没有释义时返回 undefined
const parse = (html: string) => {
    const $ = load(html);
    const word = $('.headword').first().text().trim();
    // 容器可能互相嵌套，只取最外层，避免释义重复
    const $entries = $(ENTRY_SELECTOR).filter((_, el) => !$(el).parents(ENTRY_SELECTOR).length);
    const partMap = new Map<string, string[]>();
    const parts: Part[] = [];
    const pronunciations: Pronunciation[] = [];
    const pushPart = (part: string, mean: string) => {
        if (mean.trim()) {
            parts.push({ part, means: [mean.trim()] });
        }
    }
    $entries.each((_, el) => {
        // 词性：名词、形容词等，短语动词在 anc-info-head，习语和短语在 di-info
        const partOfSpeech = ($('.posgram', el).text() || $('.anc-info-head', el).text() || $('.di-info .pos', el).first().text()).trim();
        pronunciations.push({
            part: partOfSpeech,
            us: makePhonetic($('.us .pron .ipa', el), $('.us [type="audio/mpeg"]', el), 'us'),
            uk: makePhonetic($('.uk .pron .ipa', el), $('.uk [type="audio/mpeg"]', el), 'uk'),
        });
        $('.def-block', el).each((_, block) => {
            const cnExplanation = $('.ddef_b > .trans', block).first().text().trim();
            pushPart(`${partOfSpeech}-英文释义`, $('.ddef_h', block).text());
            pushPart(`${partOfSpeech}-中文释义`, cnExplanation);
            if (cnExplanation) {
                addMap(partMap, partOfSpeech, cnExplanation);
            }
            // 有多个词条时每个释义只展示一个例句
            const $examples = $('.examp', block);
            ($entries.length > 1 ? $examples.first() : $examples).each((index, example) => {
                const $en = $('.eg', example);
                pushPart(`例句${index + 1}`, `${$en.text()}\n${$en.next('.trans').text()}`);
            });
        });
    });
    if (!word || !parts.length) {
        return undefined;
    }
    return {
        from: 'en',
        to: 'zh-Hans',
        fromParagraphs: [word],
        toDict: {
            phonetics: collectPhonetics(pronunciations),
            // 把词义转化为additions结构增加可读性
            additions: transformToAdditions([...pronunciationParts(pronunciations), ...parts]),
            parts: mapToParts(partMap),
            word,
        },
        raw: '',
        toParagraphs: [word],
    };
}

interface Pronunciation {
    part: string;
    us: Phonetic;
    uk: Phonetic;
}

// 所有词条的音标，去掉重复和空的
const collectPhonetics = (pronunciations: Pronunciation[]): Phonetic[] => {
    const seen = new Set<string>();
    return [...pronunciations.map(p => p.us), ...pronunciations.map(p => p.uk)].filter(({ type, value }) => {
        const key = `${type}:${value}`;
        if (!value || seen.has(key)) {
            return false;
        }
        seen.add(key);
        return true;
    });
}

// 不同词性读音不同时（如 record），注明每个词性对应的读音
const pronunciationParts = (pronunciations: Pronunciation[]): Part[] => {
    const groups = new Map<string, string[]>();
    pronunciations.forEach(({ part, us, uk }) => {
        const text = [us.value && `美 /${us.value}/`, uk.value && `英 /${uk.value}/`].filter(Boolean).join('  ');
        if (text && !groups.get(text)?.includes(part)) {
            addMap(groups, text, part);
        }
    });
    if (groups.size < 2) {
        return [];
    }
    return Array.from(groups, ([text, names]) => ({ part: `${names.join('、')}-发音`, means: [text] }));
}

// transform parts to additions
const transformToAdditions = (parts: Part[]) => {
    return parts.map(part => {
        return {
            name: part.part,
            value: part.means.join(';')
        }
    })
}
const makePhonetic = ($textEl: Cheerio<AnyNode>, $audioEl: Cheerio<AnyNode>, type: string): Phonetic => {
    const value = $textEl.first().text().trim();
    const audio = $audioEl.attr('src');
    return {
        type,
        value,
        tts: audio ? {
            type: 'url',
            value: `${baseUrl}${audio}`
        } : undefined
    }
}

const otherLang: Array<[string, string]> = [
    "af",
    "ar",
    "az",
    "bg",
    "bn",
    "bs",
    "cs",
    "da",
    "de",
    "el",
    "en",
    "es",
    "et",
    "fa",
    "fi",
    "fr",
    "gu",
    "he",
    "hi",
    "hr",
    "id",
    "it",
    "ja",
    "ka",
    "km",
    "kn",
    "ko",
    "lo",
    "lt",
    "lv",
    "mk",
    "ml",
    "mn",
    "mr",
    "ms",
    "my",
    "nl",
    "no",
    "pa",
    "pl",
    "pt",
    "ro",
    "ru",
    "sk",
    "sl",
    "sv",
    "ta",
    "te",
    "th",
    "tl",
    "tr",
    "uk",
    "ur",
    "vi",
    "ab",
    "sq",
    "ay",
    "ba",
    "bi",
    "nb",
    "ca",
    "cv",
    "eo",
    "ee",
    "fj",
    "lg",
    "kl",
    "ht",
    "tn",
    "ho",
    "iu",
    "ki",
    "kg",
    "kj",
    "lu",
    "mh",
    "ng",
    "nd",
    "os",
    "qu",
    "sm",
    "sg",
    "st",
    "nr",
    "ss",
    "ty",
    "tt",
    "ti",
    "to",
    "ts",
    "tk",
    "tw",
].map((e) => [e, e]);

const items: Array<[string, string]> = [["zh-Hans", "zh"], ["zh-Hant", "zh-Hant"], ...otherLang];
const langMap = new Map(items);
function supportLanguages() {
    return ['zh-Hans','en'];
}
