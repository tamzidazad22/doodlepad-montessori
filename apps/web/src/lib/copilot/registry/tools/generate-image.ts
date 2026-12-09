import { z } from 'zod'
import { defineTool } from '../define-tool'
import type { ToolContext } from '@/lib/copilot/context'
import { generateEducationalImage, type FetchLike } from '@/lib/copilot/image-generation'

export function createGenerateImageTool(deps: { fetch?: FetchLike } = {}) {
  return defineTool({
    name: 'generate_image',
    description:
      'Generate an educational illustration for the user. The image is shown to the user directly; you only receive a short summary.',
    input: z.object({
      prompt: z.string().min(1).describe('What the image should show.'),
      caption: z.string().optional().describe('Optional caption to display under the image.'),
    }),
    roles: ['operator', 'teacher_guide'],
    risk: 'read',
    kind: 'read',
    async run(input, _ctx: ToolContext) {
      const img = await generateEducationalImage(input.prompt, { fetch: deps.fetch })
      const caption = input.caption || img.text || `Illustration: ${input.prompt.trim()}`
      return {
        summary: `Generated an image for "${input.prompt.trim()}". It is displayed to the user.`,
        imageUrl: img.imageUrl,
        caption,
      }
    },
    modelOutput: (r) => ({ summary: r.summary }),
  })
}

export const generateImageTool = createGenerateImageTool()
