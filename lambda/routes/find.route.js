const { getCachedResource, putCachedResource } = require('../utils/cache');

const PARSERS = {
    deezer:     require('../parsers/deezer.parser'),
    spotify:    require('../parsers/spotify.parser'),
    soundcloud: require('../parsers/soundcloud.parser'),
    // lastfm:     require('../parsers/last.fm.parser'), // disabled: Last.fm API requires Pro subscription since 2026-12-01
    youtube:    require('../parsers/youtube.parser'),
    apple:      require('../parsers/apple.parser'),
};

const ALL_SOURCES = Object.keys(PARSERS);

async function postCallback(callback, group, album, results) {
    if (!callback) return;
    await fetch(`https://rockbot.pixis.com.ua/index.php?save_links=1&results=${encodeURIComponent(JSON.stringify({
        group,
        album,
        results
    }))}`, { method: "POST" }).catch(console.log);
    console.log(`👮 POST results to 'rockbot.pixis.com.ua'`);
}

async function runParsers(sources, group, album) {
    const results = await Promise.all(sources.map(source => PARSERS[source](group, album)));
    return results.filter(Boolean);
}

module.exports = async function findAlbum({ group, album, requestedSources, callback }) {
    const sources = requestedSources?.length
        ? requestedSources.filter(s => ALL_SOURCES.includes(s))
        : ALL_SOURCES;

    const timerLabel = `👮 TIME FIND ALBUM | ${group} - ${album} | ${sources.join(',')} | ${Date.now()}`;
    console.time(timerLabel);

    // Phase 1: check cache
    const cachedResults = {};
    const sourcesToFetch = [];

    for (const source of sources) {
        const cached = await getCachedResource(source, group, album);
        const isValid = cached && cached.link && !cached.link.includes('search?');
        if (isValid) {
            console.log(`🌼 DYNAMODB | ${source.toUpperCase()} PARSER: return prev result...`);
            cachedResults[source] = cached;
        } else {
            sourcesToFetch.push(source);
        }
    }

    if (!sourcesToFetch.length) {
        console.log(`👮 FIND ALBUM | all from cache | ${group} - ${album}`);
        console.timeEnd(timerLabel);
        await postCallback(callback, group, album, cachedResults);
        return cachedResults;
    }

    // Phase 2: run parsers for cache misses
    const apiResults = await runParsers(sourcesToFetch, group, album);
    for (const resource of apiResults) await putCachedResource(resource, group, album);

    const results = {
        ...cachedResults,
        ...apiResults.reduce((acc, r) => { acc[r.source] = r; return acc; }, {}),
    };

    console.log(`👮 FIND ALBUM | done | ${group} - ${album}`);
    console.timeEnd(timerLabel);
    await postCallback(callback, group, album, results);
    return results;
};
