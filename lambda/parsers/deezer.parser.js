async function fetchFromApi(group, album) {
    const url = `https://api.deezer.com/search/album?q=${encodeURIComponent(`${group} - ${album}`)}`;
    const response = await fetch(url);
    const data = await response.json();

    if (data.error) {
        return { source: 'deezer', error: `Deezer API: ${data.error.message}` };
    }

    const items = data.data || [];
    const groupLower = group.toLowerCase();
    const albumLower = album.toLowerCase();

    const match =
        items.find(item =>
            item.title?.toLowerCase() === albumLower &&
            item.artist?.name?.toLowerCase() === groupLower
        ) ||
        items.find(item =>
            item.title?.toLowerCase().includes(albumLower) &&
            item.artist?.name?.toLowerCase() === groupLower
        );

    if (!match) {
        // Fallback: find artist by name, then search their discography
        const artistSearchRes = await fetch(`https://api.deezer.com/search/artist?q=${encodeURIComponent(group)}`);
        const artistSearchData = await artistSearchRes.json();
        const artistMatch = artistSearchData.data?.find(a => a.name?.toLowerCase() === groupLower);
        if (artistMatch?.id) {
            const albumsRes = await fetch(`https://api.deezer.com/artist/${artistMatch.id}/albums?limit=100`);
            const albumsData = await albumsRes.json();
            const albums = albumsData.data || [];
            const albumMatch =
                albums.find(a => a.title?.toLowerCase().replace(/ - single$| - ep$/, '') === albumLower) ||
                albums.find(a => a.title?.toLowerCase().includes(albumLower));
            if (albumMatch) {
                console.log(`✨ DEZZER PARSER | found via artist lookup fallback: ${albumMatch.title}`);
                const detailRes = await fetch(`https://api.deezer.com/album/${albumMatch.id}`);
                const detail = await detailRes.json();
                const image = detail.cover_xl?.replace(/\d+x\d+/, '800x800') || null;
                return {
                    source: 'deezer',
                    link: detail.link || `https://www.deezer.com/album/${albumMatch.id}`,
                    ...(image && { image }),
                };
            }
        }
        return { source: 'deezer', error: `Album not found: ${group} - ${album}` };
    }

    const image = match.cover_xl?.replace(/\d+x\d+/, '800x800');

    return {
        source: 'deezer',
        link: match.link,
        ...(image && { image }),
    };
}


async function start(group, album) {
    console.log('✨ DEZZER PARSER:START...');
    const response = await fetchFromApi(group, album);
    console.log('✨ DEZZER PARSER:END', response);
    return response;
}

module.exports = start;
