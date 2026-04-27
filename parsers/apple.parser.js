async function fetchFromApi(group, album) {
    const url = `https://itunes.apple.com/search?term=${encodeURIComponent(`${group} ${album}`)}&media=music&entity=album&limit=10`;
    const response = await fetch(url);
    const data = await response.json();

    const items = data.results || [];
    const groupLower = group.toLowerCase();
    const albumLower = album.toLowerCase();

    const match =
        items.find(item =>
            item.collectionName?.toLowerCase() === albumLower &&
            item.artistName?.toLowerCase() === groupLower
        ) ||
        items.find(item =>
            item.collectionName?.toLowerCase().includes(albumLower) &&
            item.artistName?.toLowerCase() === groupLower
        );

    if (match) {
        const image = match.artworkUrl100?.replace('100x100bb', '800x800bb') || null;
        const link = match.collectionViewUrl?.replace(/\?.*$/, '') || null;
        return {
            source: 'apple',
            link,
            ...(image && { image }),
        };
    }

    const songResponse = await fetch(`https://itunes.apple.com/search?term=${encodeURIComponent(`${group} ${album}`)}&media=music&entity=song&limit=10`);
    const songData = await songResponse.json();
    const songs = songData.results || [];

    const songMatch =
        songs.find(item =>
            item.trackName?.toLowerCase() === albumLower &&
            item.artistName?.toLowerCase() === groupLower
        ) ||
        songs.find(item =>
            item.trackName?.toLowerCase().includes(albumLower) &&
            item.artistName?.toLowerCase() === groupLower
        );

    if (songMatch) {
        const image = songMatch.artworkUrl100?.replace('100x100bb', '800x800bb') || null;
        const link = songMatch.trackViewUrl?.replace(/[?&]uo=\d+/g, '').replace(/[?&]$/, '') || null;
        return {
            source: 'apple',
            link,
            ...(image && { image }),
        };
    }

    // Fallback: find artist by name, then lookup all their albums
    const artistSearchUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(group)}&media=music&entity=musicArtist&limit=5`;
    const artistSearchRes = await fetch(artistSearchUrl);
    const artistSearchData = await artistSearchRes.json();
    const artistMatch = artistSearchData.results?.find(a => a.artistName?.toLowerCase() === groupLower);
    if (artistMatch?.artistId) {
        const lookupUrl = `https://itunes.apple.com/lookup?id=${artistMatch.artistId}&entity=album&limit=200`;
        const lookupRes = await fetch(lookupUrl);
        const lookupData = await lookupRes.json();
        const albums = lookupData.results?.filter(r => r.wrapperType === 'collection') || [];
        const albumMatch =
            albums.find(a => a.collectionName?.toLowerCase().replace(/ - single$| - ep$/, '') === albumLower) ||
            albums.find(a => a.collectionName?.toLowerCase().includes(albumLower));
        if (albumMatch) {
            console.log(`✨ APPLE PARSER | found via artist lookup fallback: ${albumMatch.collectionName}`);
            const image = albumMatch.artworkUrl100?.replace('100x100bb', '800x800bb') || null;
            const link = albumMatch.collectionViewUrl?.replace(/\?.*$/, '') || null;
            return {
                source: 'apple',
                link,
                ...(image && { image }),
            };
        }
    }

    return { source: 'apple', error: `Not found via API: ${group} - ${album}` };
}


async function start(group, album) {
    console.log('✨ APPLE PARSER:START...');
    const response = await fetchFromApi(group, album);
    console.log('✨ APPLE PARSER:END', response);
    return response;
}

module.exports = start;
