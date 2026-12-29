import type { Desearch } from 'desearch-js';
import { resolveClient, type DesearchToolOptions } from './client';
import {
  aiSearch,
  defaultToolFactories,
  search,
  toolFactories,
  webCrawl,
  webLinksSearch,
  webSearch,
  xLinksSearch,
  xSearch,
  type DesearchToolName,
} from './tools';

export interface DesearchToolsOptions<T extends DesearchToolName = DesearchToolName>
  extends DesearchToolOptions {
  /** Only include these tools. Omit to use the default tools. Legacy tools require explicit selection. */
  include?: T[];
}

type DefaultToolName = keyof typeof defaultToolFactories;

export type DesearchTools<T extends DesearchToolName = DefaultToolName> = {
  [K in T]: ReturnType<(typeof toolFactories)[K]>;
};

/**
 * Desearch tools as an object for the `tools` option of generateText or streamText.
 * All tools share one desearch-js client, created on the first call.
 */
export function desearchTools(options?: DesearchToolOptions & { include?: undefined }): DesearchTools;
export function desearchTools<T extends DesearchToolName>(
  options: DesearchToolsOptions<T> & { include: T[] },
): DesearchTools<T>;
export function desearchTools<T extends DesearchToolName>(
  options: DesearchToolsOptions<T>,
): Partial<DesearchTools<T | DefaultToolName>>;
export function desearchTools(options: DesearchToolsOptions = {}): Partial<DesearchTools<DesearchToolName>> {
  const { include, ...clientOptions } = options;
  let client: Desearch | undefined;
  const shared: DesearchToolOptions = {
    get client() {
      return (client ??= resolveClient(clientOptions));
    },
  };
  const names = include ?? (Object.keys(defaultToolFactories) as DefaultToolName[]);
  const out: Record<string, unknown> = {};
  for (const name of names) {
    const factory = toolFactories[name];
    if (!factory) throw new Error(`Unknown Desearch tool: ${String(name)}`);
    out[name] = factory(shared);
  }
  return out;
}

export { search, aiSearch, webSearch, webLinksSearch, xSearch, xLinksSearch, webCrawl };
export type { DesearchToolOptions, DesearchToolName };
