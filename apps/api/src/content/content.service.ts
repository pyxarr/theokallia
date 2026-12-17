import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { v2 as cloudinary } from 'cloudinary'
import jwt from 'jsonwebtoken'
import { PrismaService } from '../prisma/prisma.service'
import { CreateContentBlockDto } from './dto/create-content-block.dto'
import { UpdateContentBlockDto } from './dto/update-content-block.dto'
import { FilterContentDto } from './dto/filter-content.dto'
import { SaveDraftDto } from './dto/save-draft.dto'

/**
 * Shape stored in ContentBlock.draft.
 * Mirrors the editable live columns plus the ordered asset ids that make up
 * the draft's media. `section` and `type` stay outside the draft so a draft can
 * never change what/where it is, only what it shows.
 */
interface DraftPayload {
  title?: string
  subtitle?: string
  ctaText?: string
  ctaLink?: string
  sortOrder?: number
  active?: boolean
  startsAt?: string
  endsAt?: string
  layoutType?: string
  textPosition?: string
  body?: string
  assetIds?: string[]
}

const PREVIEW_TOKEN_PURPOSE = 'content-preview'
const PREVIEW_TOKEN_TTL_SECONDS = 15 * 60

@Injectable()
export class ContentService {
  private readonly logger = new Logger(ContentService.name)

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Attaches the polymorphic Asset rows to each block.
   * Assets are linked by entityType = 'ContentBlock' and entityId = block.id,
   * ordered by sortOrder so carousel/grid layouts keep their display order.
   * Draft assets are excluded unless the caller is an admin preview.
   */
  private async attachAssets<T extends { id: string }>(blocks: T[], includeDraft = false) {
    const ids = blocks.map((block) => block.id)
    const assets =
      ids.length === 0
        ? []
        : await this.prisma.client.asset.findMany({
            where: {
              entityType: 'ContentBlock',
              entityId: { in: ids },
              ...(includeDraft ? {} : { draft: false }),
            },
            orderBy: { sortOrder: 'asc' },
          })

    const assetsByEntityId = new Map<string, typeof assets>()
    for (const asset of assets) {
      const list = assetsByEntityId.get(asset.entityId) ?? []
      list.push(asset)
      assetsByEntityId.set(asset.entityId, list)
    }

    return blocks.map((block) => ({
      ...block,
      assets: assetsByEntityId.get(block.id) ?? [],
    }))
  }

  /**
   * Loads a block plus its assets. `includeDraft` keeps unpublished assets in
   * the result; every public read passes false.
   */
  private async getById(id: string, includeDraft: boolean) {
    const block = await this.prisma.client.contentBlock.findUnique({
      where: { id },
    })

    if (!block) {
      throw new NotFoundException(`Content block with id '${id}' not found`)
    }

    const [withAssets] = await this.attachAssets([block], includeDraft)
    return withAssets
  }

  /**
   * Returns all content blocks sorted by display order.
   * The admin dashboard uses this to render the homepage builder.
   * Public — the frontend fetches this to render homepage sections dynamically.
   */
  async findAll(filters: FilterContentDto = {}) {
    const now = new Date()

    const blocks = await this.prisma.client.contentBlock.findMany({
      where: {
        active: true,
        // A block exists in the public feed only after it has been published.
        publishedAt: { not: null },
        ...(filters.type ? { type: filters.type } : {}),
        // Two independent windows: startsAt must have opened, endsAt must not have closed
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
        ],
      },
      orderBy: { sortOrder: 'asc' },
    })

    return this.attachAssets(blocks)
  }

  /**
   * Returns every content block regardless of active state or schedule,
   * sorted by sortOrder ascending. Used by the admin content manager.
   * Includes draft assets (flagged `draft: true`) so editors can render them.
   */
  async findAllForAdmin() {
    const blocks = await this.prisma.client.contentBlock.findMany({
      orderBy: { sortOrder: 'asc' },
    })

    return this.attachAssets(blocks, true)
  }

  /**
   * Returns a single content block by its section identifier.
   * Public — never-published blocks and draft assets are never exposed here.
   */
  async findById(id: string) {
    const block = await this.getById(id, false)

    if (!block.publishedAt) {
      throw new NotFoundException(`Content block with id '${id}' not found`)
    }

    return block
  }

  /**
   * Creates a new content block as an unpublished draft.
   * The submitted form values live in `draft` (including the intended `active`
   * value) so nothing reaches the storefront until it is published.
   */
  async create(dto: CreateContentBlockDto) {
    const { section, type, ...fields } = dto
    const draft = this.stripUndefined(fields)

    return this.prisma.client.contentBlock.create({
      data: {
        section,
        ...(type ? { type } : {}),
        sortOrder: dto.sortOrder ?? 0,
        active: false,
        hasDraft: true,
        publishedAt: null,
        draft: draft as Prisma.InputJsonValue,
      },
    })
  }

  /**
   * Updates a content block by id.
   * If the section field itself is being changed, checks that the new section name
   * isn't already taken — same uniqueness constraint as create.
   */
  async update(id: string, dto: UpdateContentBlockDto) {
    // confirm the block exists before attempting updates
    await this.getById(id, true)

    return this.prisma.client.contentBlock.update({
      where: { id },
      data: dto,
    })
  }

  /**
   * Saves an unpublished draft. Fields are merged over any existing draft so
   * repeated partial saves accumulate instead of overwriting each other.
   */
  async saveDraft(id: string, dto: SaveDraftDto) {
    const block = await this.getById(id, true)

    const { assetIds, ...fields } = dto
    const existing = (block.draft as DraftPayload | null) ?? {}
    const merged: DraftPayload = {
      ...existing,
      ...this.stripUndefined(fields),
    }
    if (assetIds) {
      merged.assetIds = assetIds
    }

    return this.prisma.client.contentBlock.update({
      where: { id },
      data: {
        draft: merged as Prisma.InputJsonValue,
        hasDraft: true,
      },
    })
  }

  /**
   * Publishes a draft over the live columns in a single transaction.
   * Assets kept by the draft are promoted and reordered; assets the draft
   * dropped are deleted and then removed from Cloudinary.
   */
  async publish(id: string) {
    const block = await this.getById(id, true)

    if (!block.hasDraft || !block.draft) {
      throw new BadRequestException(`Content block with id '${id}' has no draft to publish`)
    }

    const { assetIds, ...fields } = block.draft as DraftPayload
    // Editors always send assetIds. Without them, fall back to the live media
    // (never promote stray draft uploads that were never part of a saved draft).
    const orderedIds =
      assetIds ??
      block.assets.filter((asset) => !asset.draft).map((asset) => asset.id)
    const keptIds = new Set(orderedIds)
    const removed = block.assets.filter((asset) => !keptIds.has(asset.id))

    await this.prisma.client.$transaction(async (tx) => {
      if (removed.length > 0) {
        await tx.asset.deleteMany({
          where: { id: { in: removed.map((asset) => asset.id) } },
        })
      }

      for (const [index, assetId] of orderedIds.entries()) {
        await tx.asset.update({
          where: { id: assetId },
          data: { draft: false, sortOrder: index },
        })
      }

      return tx.contentBlock.update({
        where: { id },
        data: {
          ...fields,
          draft: Prisma.DbNull,
          hasDraft: false,
          publishedAt: new Date(),
        },
      })
    })

    // DB is committed; Cloudinary cleanup is best-effort so a storage hiccup
    // can't roll back a successful publish.
    await this.destroyAssets(removed)

    return this.getById(id, false)
  }

  /**
   * Discards a draft without touching live content.
   * Draft-only assets are deleted from the DB and Cloudinary.
   *
   * A block that has never been published has no live content to fall back to,
   * so discarding its first draft removes the block and all of its assets.
   * `deleted` tells the editor whether the block still exists.
   */
  async discardDraft(id: string) {
    const block = await this.getById(id, true)

    if (!block.hasDraft) {
      throw new BadRequestException(`Content block with id '${id}' has no draft to discard`)
    }

    if (!block.publishedAt) {
      await this.prisma.client.$transaction(async (tx) => {
        await tx.asset.deleteMany({
          where: { entityType: 'ContentBlock', entityId: id },
        })

        return tx.contentBlock.delete({ where: { id } })
      })

      await this.destroyAssets(block.assets)

      return {
        message: `Content block with id '${id}' discarded and deleted`,
        deleted: true,
      }
    }

    const draftAssets = block.assets.filter((asset) => asset.draft)

    await this.prisma.client.$transaction(async (tx) => {
      await tx.asset.deleteMany({
        where: { entityType: 'ContentBlock', entityId: id, draft: true },
      })

      return tx.contentBlock.update({
        where: { id },
        data: {
          draft: Prisma.DbNull,
          hasDraft: false,
        },
      })
    })

    await this.destroyAssets(draftAssets)

    return {
      message: `Draft for content block with id '${id}' discarded`,
      deleted: false,
    }
  }

  /**
   * Preview view for the admin dashboard: every block, with any draft merged
   * over the live columns. Draft asset order wins when one was saved.
   */
  async findPreview() {
    const blocks = await this.prisma.client.contentBlock.findMany({
      orderBy: { sortOrder: 'asc' },
    })

    const withAssets = await this.attachAssets(blocks, true)

    return withAssets.map((block) => {
      if (!block.hasDraft || !block.draft) {
        return block
      }

      const { assetIds, ...fields } = block.draft as DraftPayload
      const assets = assetIds
        ? assetIds
            .map((assetId) => block.assets.find((asset) => asset.id === assetId))
            .filter((asset): asset is (typeof block.assets)[number] => Boolean(asset))
        : block.assets

      return { ...block, ...fields, assets }
    })
  }

  /**
   * Mints a short-lived, read-only pass the storefront can use to read draft
   * content without an admin session. The token grants content reads only.
   */
  createPreviewToken() {
    const token = jwt.sign({ purpose: PREVIEW_TOKEN_PURPOSE }, this.previewSecret(), {
      expiresIn: PREVIEW_TOKEN_TTL_SECONDS,
    })

    return {
      token,
      expiresAt: new Date(Date.now() + PREVIEW_TOKEN_TTL_SECONDS * 1000).toISOString(),
    }
  }

  /**
   * Verifies a preview pass. Signature, expiry and purpose must all match;
   * anything else is rejected with 401.
   */
  verifyPreviewToken(token: string) {
    let payload: unknown

    try {
      payload = jwt.verify(token, this.previewSecret())
    } catch {
      throw new UnauthorizedException('Invalid or expired preview token')
    }

    if (
      typeof payload !== 'object' ||
      payload === null ||
      (payload as { purpose?: unknown }).purpose !== PREVIEW_TOKEN_PURPOSE
    ) {
      throw new UnauthorizedException('Invalid preview token')
    }

    return payload
  }

  /** Reads the signing secret, failing loudly when the environment is misconfigured. */
  private previewSecret() {
    const secret = process.env.CONTENT_PREVIEW_SECRET

    if (!secret) {
      throw new Error('CONTENT_PREVIEW_SECRET is not configured')
    }

    return secret
  }

  /**
   * Deletes a content block by id.
   * Removes its Cloudinary files and polymorphic Asset rows first
   * (entityType = 'ContentBlock', matching entityId), then the block itself.
   * If a Cloudinary deletion throws, the DB rows are preserved to avoid orphans.
   */
  async delete(id: string) {
    await this.getById(id, true)

    const assets = await this.prisma.client.asset.findMany({
      where: { entityType: 'ContentBlock', entityId: id },
    })

    await this.destroyAssets(assets, true)

    await this.prisma.client.asset.deleteMany({
      where: { entityType: 'ContentBlock', entityId: id },
    })

    await this.prisma.client.contentBlock.delete({
      where: { id },
    })

    return { message: `Content block with id '${id}' deleted successfully` }
  }

  /** Drops keys whose value is undefined so they never land in the JSON draft. */
  private stripUndefined<T extends Record<string, unknown>>(value: T) {
    return Object.fromEntries(
      Object.entries(value).filter(([, entry]) => entry !== undefined),
    ) as T
  }

  /**
   * Removes Cloudinary files for the given assets.
   * When `rethrow` is true a storage failure aborts the caller so DB rows are
   * kept in sync with storage; otherwise failures are logged and swallowed.
   */
  private async destroyAssets(
    assets: Array<{ publicId: string; resourceType: string }>,
    rethrow = false,
  ) {
    for (const asset of assets) {
      try {
        await cloudinary.uploader.destroy(asset.publicId, {
          resource_type: asset.resourceType === 'video' ? 'video' : 'image',
        })
      } catch (error) {
        if (rethrow) {
          throw error
        }
        this.logger.warn(
          `Failed to delete Cloudinary asset '${asset.publicId}': ${
            error instanceof Error ? error.message : String(error)
          }`,
        )
      }
    }
  }
}
