# desearch-ai-sdk

Use the Desearch Search API with the [AI SDK](https://ai-sdk.dev) to find ranked web pages and matching passages.

## Install from this checkout

The examples below use the tools in this source tree. Build the package in the repository root.

```bash
npm ci
npm run build
npm pack
```

Copy the resulting tarball into your app directory and run

```bash
npm install ./desearch-ai-sdk-*.tgz ai zod
```

Set `DESEARCH_API_KEY` on the server using a [Desearch API key](https://console.desearch.ai/api-keys?utm_source=desearch-ai-sdk&utm_medium=referral&utm_campaign=setup). You can also pass `{ apiKey }` or an existing `desearch-js` client as `{ client }`.

## Search with your model

Pass a tool-capable model to this function. The model can call `search` and use the results to answer the prompt.

```ts
import { generateText, isStepCount, type LanguageModel } from 'ai';
import { desearchTools } from 'desearch-ai-sdk';

export async function findPages(model: LanguageModel, prompt: string) {
  const { text } = await generateText({
    model,
    prompt,
    tools: desearchTools(),
    stopWhen: isStepCount(2),
  });
  return text;
}
```

### Default tools

| Tool | Input and result |
| --- | --- |
| `search` | Sends a required `query` to the Search API (`POST /search`). Each page in `results` has a `title`, a `url` and optional `highlights`. |
| `webSearch` | Takes a `query` and optional `start` offset. Returns a page of links and snippets in `data`. |
| `xSearch` | Finds X posts by `query` with optional filters. |
| `webCrawl` | Fetches a public `url` as text or HTML. |

For `search`, set `mode` to `fast` or `balanced`, choose a result `count` of `10`, `15` or `20`, or set `highlights` to `false` to omit matching passages. Omit these options to use the API defaults.

To use just the Search API, pass `desearchTools({ include: ['search'] })` or import `search` and pass `{ search: search() }` as your tools. An explicit `include` list replaces the defaults.

### Legacy AI Search for existing customers only

`aiSearch`, `webLinksSearch` and `xLinksSearch` are excluded from the default set. Existing integrations can keep their named imports or select the tools they use explicitly, for example `desearchTools({ include: ['webLinksSearch'] })`. When migrating a web query to `search`, use `query` in place of `prompt` and read `results` from the response.

License: MIT
