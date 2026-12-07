import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// The default id generator drops the .en / .es infix, which would make
// bloom.en.mdx and bloom.es.mdx collide on the same id. Keep the filename.
const generateId = ({ entry }: { entry: string }) => entry.replace(/\.mdx$/, '');

const lang = z.enum(['en', 'es']);

const caseStudies = defineCollection({
  loader: glob({ base: './src/content/case-studies', pattern: '**/*.mdx', generateId }),
  schema: z.object({
    title: z.string(),
    tagline: z.string(),
    stack: z.array(z.string()),
    order: z.number(),
    lang,
    slug: z.string(),
    heroPlaceholder: z.boolean().default(true),
  }),
});

const galleryEntry = z.object({
  title: z.string(),
  blurb: z.string(),
  stack: z.array(z.string()),
  order: z.number(),
  lang,
  slug: z.string(),
  gifPlaceholder: z.boolean().default(true),
  /**
   * The program's own key presses, shown over the capture as it plays: each
   * from `at` seconds until the next. Keys go in brackets (`[R] reflection`);
   * `off` marks the program's starting state, before any key.
   */
  keys: z
    .array(z.object({ at: z.number(), text: z.string(), off: z.boolean().default(false) }))
    .default([]),
  /**
   * Third-party assets the capture shows, credited under the stack: what it
   * is and whose (`text`, linked to `href`), and its licence if it has one.
   */
  credits: z
    .array(
      z.object({
        text: z.string(),
        href: z.string().url().optional(),
        license: z.string().optional(),
        licenseHref: z.string().url().optional(),
      }),
    )
    .default([]),
});

const experiments = defineCollection({
  loader: glob({ base: './src/content/experiments', pattern: '**/*.mdx', generateId }),
  schema: galleryEntry,
});

const gpuTechniques = defineCollection({
  loader: glob({ base: './src/content/gpu-techniques', pattern: '**/*.mdx', generateId }),
  schema: galleryEntry,
});

export const collections = {
  'case-studies': caseStudies,
  experiments: experiments,
  'gpu-techniques': gpuTechniques,
};
