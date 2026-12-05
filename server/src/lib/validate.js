import { z } from 'zod';
import { REACTION_KINDS, POST_REACTION_KINDS, PURPOSE_KEYS, POST_TYPE_KEYS } from './content.js';

// Strip control characters (except newlines/tabs) and trim. All text is stored
// as plain text and rendered as text by the client, never as HTML.
export const clean = (s) => String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, '').replace(/\r\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim();

export const text = (min, max, label = 'This') =>
  z.preprocess((v) => clean(v), z.string().min(min, min > 0 ? `${label} is required${min > 1 ? ` (at least ${min} characters)` : ''}.` : undefined).max(max, `${label} must be ${max} characters or fewer.`));

export const username = z.preprocess((v) => clean(v).replace(/^@/, '').toLowerCase(),
  z.string().regex(/^[a-z0-9_.]{3,20}$/, 'Usernames are 3–20 characters: letters, numbers, dots and underscores.')
    .refine((u) => !/^(admin|timu|support|moderator|mod|staff|official|system|anonymous|deleted|me|settings|api)/.test(u), 'That username is reserved.'));

export const email = z.preprocess((v) => clean(v).toLowerCase(), z.string().email('Enter a valid email address.').max(254));
export const password = z.string().min(8, 'Passwords need at least 8 characters.').max(200)
  .refine((p) => /[a-zA-Z]/.test(p) && /[0-9]/.test(p), 'Use at least one letter and one number.');

export const tag = z.preprocess((v) => clean(v).replace(/^#/, '').toLowerCase().replace(/\s+/g, '-'),
  z.string().regex(/^[a-z0-9][a-z0-9-]{0,29}$/, 'Tags use letters, numbers and dashes (max 30).'));

export const uuid = z.string().uuid('Invalid id.');
export const reactionKind = z.enum(REACTION_KINDS);
export const postReactionKind = z.enum(POST_REACTION_KINDS);
export const purpose = z.enum(PURPOSE_KEYS);
export const postType = z.enum(POST_TYPE_KEYS);
export const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const emoji = z.preprocess((v) => clean(v), z.string().min(1).max(16));

export const image = z.object({ url: z.string().max(500), width: z.number().int().positive(), height: z.number().int().positive() });

export const postInput = z.object({
  title: text(0, 140, 'Title').default(''),
  body: text(0, 5000, 'Post').default(''),
  type: postType.default('text'),
  purpose: purpose.default('sharing'),
  categorySlug: z.string().max(40).nullish(),
  communitySlug: z.string().max(40).nullish(),
  tags: z.array(tag).max(6, 'Up to 6 tags.').default([]),
  images: z.array(image).max(4, 'Up to 4 images per post.').default([]),
  anon: z.boolean().default(false),
  poll: z.object({
    options: z.array(text(1, 80, 'Poll option')).min(2, 'Polls need at least 2 options.').max(6, 'Up to 6 options.'),
    durationHours: z.number().int().min(1).max(24 * 7).default(24),
  }).nullish(),
  promptId: z.number().int().nullish(),
  draft: z.boolean().default(false),
});

export const pageQuery = z.object({
  cursor: z.coerce.number().int().min(0).max(10000).default(0),
  limit: z.coerce.number().int().min(1).max(50).default(15),
});
