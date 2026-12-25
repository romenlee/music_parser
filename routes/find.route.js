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

async function saveToCache(resource, group, album) {
    if (!resource.link) return;
    const existing = await global.MONGO_COLLECTION_PARSER.findOne({ _id: `${resource.source} | ${group} | ${album}` });
    if (!existing) {
        await global.MONGO_COLLECTION_PARSER.insertOne({
            ...resource,
            _id: `${resource.source} | ${group} | ${album}`
        });
        console.log(`🌼 MONGO DB | SAVED: [${resource.source} | ${group} | ${album}]`);
    }
}

async function runParsers(sources, group, album) {
    const results = await Promise.all(sources.map(source => PARSERS[source](group, album)));
    return results.filter(Boolean);
}

module.exports = async function (req, res) {
    const resources = req.query.q ? req.query.q.toLowerCase().split(',').filter(s => ALL_SOURCES.includes(s)) : [];
    const callback = req.query.callback;

    const group = req.params.group.toLowerCase().trim();
    const album = req.params.album.toLowerCase().trim();
    const requestedSources = resources.length ? resources : ALL_SOURCES;

    const timerLabel = `👮 TIME FIND ALBUM | ${group} - ${album} | ${resources.join(',')} | ${Date.now()}`;
    console.time(timerLabel);

    // Phase 1: check cache
    const cachedResults = {};
    const sourcesToFetch = [];

    for (const source of requestedSources) {
        const cached = await global.MONGO_COLLECTION_PARSER.findOne({ _id: `${source} | ${group} | ${album}` });
        const isValid = cached && !cached.link.includes('search?');
        if (isValid) {
            console.log(`🌼 MONGO DB | ${source.toUpperCase()} PARSER: return prev result...`);
            cachedResults[source] = cached;
        } else {
            sourcesToFetch.push(source);
        }
    }

    if (!sourcesToFetch.length) {
        console.log(`👮 FIND ALBUM | all from cache | ${group} - ${album}`);
        console.timeEnd(timerLabel);
        res.send(cachedResults);
        await postCallback(callback, group, album, cachedResults);
        return;
    }

    // Phase 2: run all parsers via API
    const apiResults = await runParsers(sourcesToFetch, group, album);
    for (const resource of apiResults) await saveToCache(resource, group, album);

    const results = {
        ...cachedResults,
        ...apiResults.reduce((acc, r) => { acc[r.source] = r; return acc; }, {}),
    };

    console.log(`👮 FIND ALBUM | done | ${group} - ${album}`);
    console.timeEnd(timerLabel);
    res.send(results);
    await postCallback(callback, group, album, results);
};
