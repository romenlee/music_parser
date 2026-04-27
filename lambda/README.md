# music-parser — AWS Lambda

Production version of music-parser. Serverless stack on AWS (eu-central-1), managed by AWS SAM.

## Infrastructure

| Resource | Details |
|---|---|
| HTTP API Gateway v2 | `GET /find/{group}/{album}` |
| Lambda function | nodejs24.x, 256 MB, 30s timeout |
| DynamoDB table `parser_cache` | Partition key `pk`, 5 RCU / 5 WCU |

## Local dev

Requires AWS profile `R_OMEN` with access to DynamoDB in eu-central-1.

```bash
# Fill in real LASTFM_API_KEY in env-vars.local.json
sam build && sam local start-api --profile R_OMEN --region eu-central-1 --env-vars env-vars.local.json
```

`env-vars.local.json` is gitignored — copy from the example:

```json
{
  "MusicParserFunction": {
    "CACHE_TABLE_NAME": "parser_cache",
    "LASTFM_API_KEY": "your_lastfm_api_key_here"
  }
}
```

## Deploy

```bash
sam build && sam deploy
```

Parameters are read from `samconfig.toml` (gitignored, generated after first `sam deploy --guided`).

## Logs

```bash
sam logs -n MusicParserFunction --stack-name music-parser --tail
```

## Inspect cache

```bash
aws dynamodb scan --table-name parser_cache --region eu-central-1 --profile R_OMEN --max-items 10
```

## Adding a new parser

1. Create `parsers/<name>.parser.js` exporting `async function start(group, album)`
2. Return `{ source, link, image? }` on success or `{ source, error }` on failure
3. Add it to the `PARSERS` map in `routes/find.route.js`
