import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { config } from '../config.js';

/** Why a generation didn't produce anything usable. Safe to store; never shown as content. */
export class AiError extends Error {}

let client = null;

/**
 * The one place TIMU talks to an AI model. Returns an object matching `schema`,
 * or throws AiError. Callers must never invent a stand-in when this throws.
 * (An object so tests can swap `generate` for a stub.)
 */
export const ai = {
  enabled: () => !!config.ai.apiKey,
  async generate({ system, prompt, schema, effort = 'medium' }) {
    if (!config.ai.apiKey) throw new AiError('not_configured');
    client ||= new Anthropic({ apiKey: config.ai.apiKey, timeout: 180_000 });
    let res;
    try {
      res = await client.beta.messages.parse({
        model: config.ai.model,
        max_tokens: 16000,
        system,
        messages: [{ role: 'user', content: prompt }],
        output_config: { effort, format: betaZodOutputFormat(schema) },
        // If the main model declines, the API retries on a suitable one by itself.
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
      });
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) throw new AiError('bad_api_key');
      if (e instanceof Anthropic.RateLimitError) throw new AiError('rate_limited');
      if (e instanceof Anthropic.APIConnectionError) throw new AiError('unreachable');
      if (e instanceof Anthropic.APIError) throw new AiError(`api_${e.status || 'error'}`);
      throw new AiError('bad_output'); // cut-off or malformed JSON
    }
    if (res.stop_reason !== 'end_turn') throw new AiError(`stopped_${res.stop_reason}`);
    const parsed = schema.safeParse(res.parsed_output);
    if (!parsed.success) throw new AiError('bad_output');
    return parsed.data;
  },
};
