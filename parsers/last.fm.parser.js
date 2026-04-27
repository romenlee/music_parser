const LASTFM_API_KEY = process.env.LASTFM_API_KEY;

async function fetchFromApi(group, album) {
    const url = `https://ws.audioscrobbler.com/2.0/?method=album.getinfo&artist=${encodeURIComponent(group)}&album=${encodeURIComponent(album)}&api_key=${LASTFM_API_KEY}&format=json`;
    const response = await fetch(url);
    const data = await response.json();

    if (data.error) {
        return { source: 'lastfm', error: `Last.fm API: ${data.message}` };
    }

    const images = data.album.image || [];
    const image = ([...images].reverse().find(img => img['#text'])?.['#text'] || null)?.replace(/\/\d+x\d+\//, '/800x800/');

    return { source: 'lastfm', link: data.album.url, ...(image && { image }) };
}


async function start(group, album) {
    console.log('✨ LAST.FM PARSER:START...');
    const response = await fetchFromApi(group, album);
    console.log('✨ LAST.FM PARSER:END');
    return response;
}

module.exports = start;
