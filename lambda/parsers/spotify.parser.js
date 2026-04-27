const { getConfig, putConfig } = require('../utils/cache');

const EMBED_TOKEN_URL = 'https://open.spotify.com/embed/track/3HHqVJHqwgkxWhOQ4MhLB6';
const PATHFINDER_URL  = 'https://api-partner.spotify.com/pathfinder/v1/query';
const BUNDLE_INDEX_URL = 'https://open.spotify.com/';
// Extracted from web-player bundle; auto-refreshed at runtime if Spotify rotates it
let SEARCH_HASH = 'f78953bf9207d73493c27284103f5aeb6e728876d5793851bf79bc706127ff70';

const HEADERS_BASE = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Origin': 'https://open.spotify.com',
    'Referer': 'https://open.spotify.com/',
};

// In-memory cache for warm Lambda instances; DynamoDB is the fallback across cold starts
let _token = null;
let _tokenExp = 0;
// Prevents redundant DynamoDB reads for SEARCH_HASH within the same Lambda instance lifetime
let _hashLoaded = false;

async function getAnonToken() {
    // 1. In-memory hit (warm instance)
    if (_token && Date.now() < _tokenExp - 60_000) return _token;

    // 2. DynamoDB hit (cross-instance / cold start)
    const cached = await getConfig('spotify_token').catch(() => null);
    if (cached?.token && Date.now() < cached.tokenExp - 60_000) {
        _token = cached.token;
        _tokenExp = cached.tokenExp;
        return _token;
    }

    // 3. Fetch fresh token from Spotify embed page
    const res = await fetch(EMBED_TOKEN_URL, { headers: { ...HEADERS_BASE, 'Accept': 'text/html' } });
    const html = await res.text();
    const tokenMatch = html.match(/"accessToken":"(BQ[^"]+)"/);
    const expMatch   = html.match(/"accessTokenExpirationTimestampMs":(\d+)/);
    _token    = tokenMatch ? tokenMatch[1] : null;
    _tokenExp = expMatch ? parseInt(expMatch[1]) : Date.now() + 30 * 60_000;

    // Fire-and-forget: don't block the response on the DynamoDB write
    if (_token) putConfig('spotify_token', { token: _token, tokenExp: _tokenExp }).catch(() => {});

    return _token;
}

// Loads SEARCH_HASH from DynamoDB once per Lambda instance lifetime
async function ensureSearchHash() {
    if (_hashLoaded) return;
    _hashLoaded = true;
    const cached = await getConfig('spotify_search_hash').catch(() => null);
    if (cached?.hash) SEARCH_HASH = cached.hash;
}

async function refreshSearchHash() {
    const res = await fetch(BUNDLE_INDEX_URL, { headers: HEADERS_BASE });
    const html = await res.text();
    const bundleUrl = (html.match(/https:\/\/open\.spotifycdn\.com\/cdn\/build\/web-player\/web-player\.[a-f0-9]+\.js/) || [])[0];
    if (!bundleUrl) return;
    const bundle = await fetch(bundleUrl, { headers: HEADERS_BASE }).then(r => r.text());
    const m = bundle.match(/"assistedCurationSearch","query","([a-f0-9]{64})"/);
    if (m) {
        SEARCH_HASH = m[1];
        // Persist the refreshed hash so other Lambda instances pick it up immediately
        putConfig('spotify_search_hash', { hash: SEARCH_HASH }).catch(() => {});
    }
    console.log('✨ SPOTIFY Refresh search hash ', SEARCH_HASH);
}

async function pathfinderSearch(token, term) {
    await ensureSearchHash();
    const variables = JSON.stringify({ term, catalogue: '', limit: 10, includeAudiobooks: false });
    const extensions = JSON.stringify({ persistedQuery: { version: 1, sha256Hash: SEARCH_HASH } });
    const url = `${PATHFINDER_URL}?operationName=assistedCurationSearch&variables=${encodeURIComponent(variables)}&extensions=${encodeURIComponent(extensions)}`;
    const res = await fetch(url, {
        headers: { ...HEADERS_BASE, 'Authorization': `Bearer ${token}`, 'Accept': 'application/json', 'app-platform': 'WebPlayer', 'spotify-app-version': '1.2.89.310' },
    });
    if (res.status === 400) {
        // Hash likely rotated — refresh and signal caller to retry
        await refreshSearchHash();
        return null;
    }
    if (!res.ok) return [];
    const data = await res.json();
    return (data.data?.searchV2?.albumsV2?.items || []).map(i => i.data.uri);
}

async function getAlbumMeta(albumId) {
    const res = await fetch(`https://open.spotify.com/embed/album/${albumId}`, { headers: { ...HEADERS_BASE, 'Accept': 'text/html' } });
    if (!res.ok) return null;
    const html = await res.text();
    const m = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]+?)<\/script>/);
    if (!m) return null;
    try {
        const entity = JSON.parse(m[1]).props?.pageProps?.state?.data?.entity;
        if (!entity) return null;
        const images = entity.visualIdentity?.image || entity.coverArt?.sources || [];
        const image = images.reduce((a, b) => (!a || (b.maxWidth || b.width || 0) > (a.maxWidth || a.width || 0)) ? b : a, null)?.url || null;
        return {
            name: entity.name,
            artist: entity.subtitle || (entity.artists?.[0]?.name) || '',
            link: `https://open.spotify.com/album/${albumId}`,
            image,
        };
    } catch { return null; }
}

async function fetchFromApi(group, album) {
    const token = await getAnonToken();
    if (!token) return { source: 'spotify', error: 'Failed to obtain anon token' };

    let uris = await pathfinderSearch(token, `${group} ${album}`);
    if (uris === null) {
        // Hash was rotated; retry once with refreshed hash
        uris = await pathfinderSearch(token, `${group} ${album}`) || [];
    }
    if (!uris.length) return { source: 'spotify', error: `Album not found: ${group} - ${album}` };

    const groupLower = group.toLowerCase();
    const albumLower = album.toLowerCase();

    const metas = await Promise.all(uris.slice(0, 6).map(uri => getAlbumMeta(uri.split(':')[2])));
    const valid = metas.filter(Boolean);

    const byArtist = valid.filter(m => m.artist.toLowerCase() === groupLower);
    if (!byArtist.length) return { source: 'spotify', error: `Artist not found: ${group}` };

    const match = byArtist.find(m => m.name.toLowerCase() === albumLower)
               || byArtist.find(m => m.name.toLowerCase().includes(albumLower));
    if (!match) return { source: 'spotify', error: `Album not found: ${group} - ${album}` };

    return {
        source: 'spotify',
        link: match.link,
        ...(match.image && { image: match.image }),
    };
}


async function start(group, album) {
    console.log('✨ SPOTIFY PARSER:START...');
    const response = await fetchFromApi(group, album).catch(e => ({ source: 'spotify', error: e.toString() }));
    console.log('✨ SPOTIFY PARSER:END');
    return response;
}

module.exports = start;
