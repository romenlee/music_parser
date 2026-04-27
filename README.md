# music-parser

REST API that searches for an album across multiple music platforms in parallel and returns links and cover images.

## Supported sources

| Source | Notes |
|---|---|
| Deezer | Public API, no auth |
| Spotify | Anonymous token from embed page |
| SoundCloud | Searches playlists, then tracks |
| Last.fm | Requires `LASTFM_API_KEY` |
| YouTube Music | Searches albums, then songs, then artist discography |
| Apple Music | Public iTunes Search API, no auth |

## API

```
GET /find/:group/:album?q=deezer,spotify&callback=https://...
```

- `q` — comma-separated list of sources to query (default: all)
- `callback` — URL to POST results to after response is sent

**Response:**
```json
{
  "spotify": { "source": "spotify", "link": "https://open.spotify.com/album/...", "image": "https://..." },
  "deezer":  { "source": "deezer",  "link": "https://www.deezer.com/album/...", "image": "https://..." }
}
```

## Versions

- **`/`** — Express version for local development (uses MongoDB cache)
- **`/lambda/`** — AWS Lambda version (production, uses DynamoDB cache)

## Local dev (Express)

```bash
cp .env.example .env   # fill in real values
yarn install
yarn dev               # nodemon, auto-restart on changes
```

### Environment variables

| Variable | Description |
|---|---|
| `MONGODB_URI` | MongoDB connection string |
| `LASTFM_API_KEY` | Last.fm API key |
| `PORT` | Port (default: 3001) |

See [`lambda/`](lambda/) for the production AWS Lambda version.
