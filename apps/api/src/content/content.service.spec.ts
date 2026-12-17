import { Prisma } from '@prisma/client'
import { NotFoundException, UnauthorizedException } from '@nestjs/common'
import { v2 as cloudinary } from 'cloudinary'
import jwt from 'jsonwebtoken'
import { ContentService } from './content.service'
import { PrismaService } from '../prisma/prisma.service'

jest.mock('cloudinary', () => ({
  v2: {
    config: jest.fn(),
    uploader: {
      destroy: jest.fn().mockResolvedValue({ result: 'ok' }),
    },
  },
}))

/**
 * Unit tests for the content-block queries and the draft/publish flow.
 * Public reads must be limited to active blocks inside their start/end window
 * (null bounds meaning "no restriction"), returned in sortOrder ascending, and
 * never expose draft assets. Admin reads may include drafts.
 */
describe('ContentService', () => {
  const contentBlock = {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  }
  const asset = {
    findMany: jest.fn(),
    update: jest.fn(),
    deleteMany: jest.fn(),
  }
  const prisma = {
    client: {
      contentBlock,
      asset,
      $transaction: jest.fn(),
    },
  }
  let service: ContentService

  const block = (overrides: Record<string, unknown> = {}) => ({
    id: 'block_1',
    section: 'hero',
    type: 'hero',
    draft: null,
    hasDraft: false,
    publishedAt: null,
    ...overrides,
  })

  beforeEach(() => {
    jest.resetAllMocks()
    asset.findMany.mockResolvedValue([])
    prisma.client.$transaction.mockImplementation((fn: (tx: typeof prisma.client) => unknown) =>
      fn(prisma.client),
    )
    service = new ContentService(prisma as unknown as PrismaService)
  })

  describe('findAll (public)', () => {
    it('filters to active blocks inside their start/end window and sorts by sortOrder', async () => {
      contentBlock.findMany.mockResolvedValueOnce([])
      const before = new Date()

      await service.findAll()

      const args = contentBlock.findMany.mock.calls[0][0]
      expect(args.orderBy).toEqual({ sortOrder: 'asc' })
      expect(args.where.active).toBe(true)
      expect(args.where.publishedAt).toEqual({ not: null })

      // Two independent OR windows: startsAt (already open) and endsAt (not yet passed)
      expect(args.where.AND).toHaveLength(2)
      expect(args.where.AND[0].OR[0]).toEqual({ startsAt: null })
      expect(args.where.AND[1].OR[0]).toEqual({ endsAt: null })

      const startsAtBound = args.where.AND[0].OR[1].startsAt.lte
      const endsAtBound = args.where.AND[1].OR[1].endsAt.gte
      expect(startsAtBound).toBeInstanceOf(Date)
      expect(endsAtBound).toBeInstanceOf(Date)
      expect(startsAtBound.getTime()).toBeGreaterThanOrEqual(before.getTime())
    })

    it('omits the type filter when none is supplied', async () => {
      contentBlock.findMany.mockResolvedValueOnce([])

      await service.findAll()

      expect(contentBlock.findMany.mock.calls[0][0].where.type).toBeUndefined()
    })

    it('applies the optional type filter', async () => {
      contentBlock.findMany.mockResolvedValueOnce([])

      await service.findAll({ type: 'promotion' })

      expect(contentBlock.findMany.mock.calls[0][0].where.type).toBe('promotion')
    })

    it('excludes draft assets from the public listing', async () => {
      contentBlock.findMany.mockResolvedValueOnce([block()])

      await service.findAll()

      expect(asset.findMany.mock.calls[0][0].where.draft).toBe(false)
    })
  })

  describe('findAllForAdmin', () => {
    it('returns every block unfiltered, sorted by sortOrder', async () => {
      contentBlock.findMany.mockResolvedValueOnce([])

      await service.findAllForAdmin()

      expect(contentBlock.findMany).toHaveBeenCalledWith({
        orderBy: { sortOrder: 'asc' },
      })
    })

    it('keeps draft assets in the admin listing', async () => {
      contentBlock.findMany.mockResolvedValueOnce([block()])

      await service.findAllForAdmin()

      expect(asset.findMany.mock.calls[0][0].where.draft).toBeUndefined()
    })
  })

  describe('findById (public)', () => {
    it('excludes draft assets', async () => {
      contentBlock.findUnique.mockResolvedValueOnce(
        block({ publishedAt: new Date().toISOString() }),
      )

      await service.findById('block_1')

      expect(asset.findMany.mock.calls[0][0].where).toEqual({
        entityType: 'ContentBlock',
        entityId: { in: ['block_1'] },
        draft: false,
      })
    })

    it('hides a block that has never been published', async () => {
      contentBlock.findUnique.mockResolvedValueOnce(block({ publishedAt: null }))

      await expect(service.findById('block_1')).rejects.toThrow(NotFoundException)
    })
  })

  describe('create', () => {
    it('stores the submitted values in the draft and keeps the block unpublished', async () => {
      contentBlock.create.mockResolvedValueOnce(block({ id: 'block_new' }))

      await service.create({
        section: 'hero',
        type: 'hero',
        title: 'Draft hero',
        subtitle: 'Not live yet',
        ctaText: 'Shop',
        ctaLink: '/shop',
        layoutType: 'single',
        textPosition: 'bottom-left',
        sortOrder: 2,
        active: true,
      })

      expect(contentBlock.create).toHaveBeenCalledWith({
        data: {
          section: 'hero',
          type: 'hero',
          sortOrder: 2,
          active: false,
          hasDraft: true,
          publishedAt: null,
          draft: {
            title: 'Draft hero',
            subtitle: 'Not live yet',
            ctaText: 'Shop',
            ctaLink: '/shop',
            layoutType: 'single',
            textPosition: 'bottom-left',
            sortOrder: 2,
            active: true,
          },
        },
      })
    })
  })

  describe('saveDraft', () => {
    it('merges new fields over an existing draft and flags the block', async () => {
      contentBlock.findUnique.mockResolvedValueOnce(
        block({ draft: { title: 'Old draft', active: false }, hasDraft: true }),
      )

      await service.saveDraft('block_1', {
        subtitle: 'New subtitle',
        assetIds: ['asset_2'],
      })

      expect(contentBlock.update).toHaveBeenCalledWith({
        where: { id: 'block_1' },
        data: {
          draft: {
            title: 'Old draft',
            active: false,
            subtitle: 'New subtitle',
            assetIds: ['asset_2'],
          },
          hasDraft: true,
        },
      })
    })

    it('omits undefined fields so they never overwrite the stored draft', async () => {
      contentBlock.findUnique.mockResolvedValueOnce(block())

      await service.saveDraft('block_1', { title: 'Fresh draft', ctaText: undefined })

      expect(contentBlock.update.mock.calls[0][0].data.draft).toEqual({
        title: 'Fresh draft',
      })
    })
  })

  describe('publish', () => {
    it('copies draft fields live, promotes kept assets and removes dropped ones', async () => {
      const liveAsset = {
        id: 'asset_1',
        publicId: 'theokallia/content/old',
        resourceType: 'image',
        draft: false,
        entityId: 'block_1',
      }
      const draftAsset = {
        id: 'asset_2',
        publicId: 'theokallia/content/new',
        resourceType: 'image',
        draft: true,
        entityId: 'block_1',
      }

      contentBlock.findUnique.mockResolvedValue(
        block({
          draft: { title: 'Published title', active: true, assetIds: ['asset_2'] },
          hasDraft: true,
          active: false,
          assets: [liveAsset, draftAsset],
        }),
      )
      asset.findMany.mockResolvedValue([liveAsset, draftAsset])

      await service.publish('block_1')

      // The dropped live asset is deleted before Cloudinary cleanup.
      expect(asset.deleteMany).toHaveBeenCalledWith({
        where: { id: { in: ['asset_1'] } },
      })
      expect(asset.update).toHaveBeenCalledWith({
        where: { id: 'asset_2' },
        data: { draft: false, sortOrder: 0 },
      })

      const updateArgs = contentBlock.update.mock.calls[0][0]
      expect(updateArgs.where).toEqual({ id: 'block_1' })
      expect(updateArgs.data.title).toBe('Published title')
      expect(updateArgs.data.active).toBe(true)
      expect(updateArgs.data.assetIds).toBeUndefined()
      expect(updateArgs.data.draft).toBe(Prisma.DbNull)
      expect(updateArgs.data.hasDraft).toBe(false)
      expect(updateArgs.data.publishedAt).toBeInstanceOf(Date)

      expect(cloudinary.uploader.destroy).toHaveBeenCalledWith(
        'theokallia/content/old',
        { resource_type: 'image' },
      )
    })

    it('rejects publishing when there is no draft', async () => {
      contentBlock.findUnique.mockResolvedValueOnce(block())

      await expect(service.publish('block_1')).rejects.toThrow('has no draft to publish')
      expect(prisma.client.$transaction).not.toHaveBeenCalled()
    })
  })

  describe('discardDraft', () => {
    it('deletes draft assets and clears the draft without touching live fields', async () => {
      const draftAsset = {
        id: 'asset_2',
        publicId: 'theokallia/content/new',
        resourceType: 'video',
        draft: true,
        entityId: 'block_1',
      }
      contentBlock.findUnique.mockResolvedValue(
        block({
          draft: { title: 'Never shipped' },
          hasDraft: true,
          publishedAt: new Date().toISOString(),
        }),
      )
      asset.findMany.mockResolvedValue([draftAsset])

      const result = await service.discardDraft('block_1')

      expect(asset.deleteMany).toHaveBeenCalledWith({
        where: { entityType: 'ContentBlock', entityId: 'block_1', draft: true },
      })
      expect(contentBlock.update).toHaveBeenCalledWith({
        where: { id: 'block_1' },
        data: { draft: Prisma.DbNull, hasDraft: false },
      })
      expect(cloudinary.uploader.destroy).toHaveBeenCalledWith(
        'theokallia/content/new',
        { resource_type: 'video' },
      )
      expect(result.deleted).toBe(false)
    })

    it('deletes a never-published block and all of its assets', async () => {
      const imageAsset = {
        id: 'asset_1',
        publicId: 'theokallia/content/image',
        resourceType: 'image',
        draft: true,
        entityId: 'block_1',
      }
      const videoAsset = {
        id: 'asset_2',
        publicId: 'theokallia/content/video',
        resourceType: 'video',
        draft: false,
        entityId: 'block_1',
      }
      contentBlock.findUnique.mockResolvedValue(
        block({
          draft: { title: 'Never published' },
          hasDraft: true,
          publishedAt: null,
        }),
      )
      asset.findMany.mockResolvedValue([imageAsset, videoAsset])

      const result = await service.discardDraft('block_1')

      expect(asset.deleteMany).toHaveBeenCalledWith({
        where: { entityType: 'ContentBlock', entityId: 'block_1' },
      })
      expect(contentBlock.delete).toHaveBeenCalledWith({ where: { id: 'block_1' } })
      expect(cloudinary.uploader.destroy).toHaveBeenCalledWith(
        'theokallia/content/image',
        { resource_type: 'image' },
      )
      expect(cloudinary.uploader.destroy).toHaveBeenCalledWith(
        'theokallia/content/video',
        { resource_type: 'video' },
      )
      expect(result.deleted).toBe(true)
    })

    it('rejects discarding when there is no draft', async () => {
      contentBlock.findUnique.mockResolvedValueOnce(
        block({ publishedAt: new Date().toISOString() }),
      )

      await expect(service.discardDraft('block_1')).rejects.toThrow('has no draft to discard')
    })
  })

  describe('findPreview', () => {
    it('merges draft fields and uses the draft asset order', async () => {
      const liveAsset = { id: 'asset_1', draft: false, sortOrder: 0, entityId: 'block_1' }
      const draftAsset = { id: 'asset_2', draft: true, sortOrder: 1, entityId: 'block_1' }
      contentBlock.findMany.mockResolvedValueOnce([
        block({
          title: 'Live title',
          draft: { title: 'Draft title', assetIds: ['asset_2'] },
          hasDraft: true,
        }),
        block({ id: 'block_2', draft: null, hasDraft: false }),
      ])
      asset.findMany.mockResolvedValue([liveAsset, draftAsset])

      const [first, second] = await service.findPreview()

      expect(asset.findMany.mock.calls[0][0].where.draft).toBeUndefined()
      expect(first.title).toBe('Draft title')
      expect(first.assets).toEqual([draftAsset])
      expect(second.assets).toEqual([])
    })

    it('includes blocks that have never been published', async () => {
      contentBlock.findMany.mockResolvedValueOnce([
        block({
          publishedAt: null,
          draft: { title: 'Never published' },
          hasDraft: true,
        }),
      ])

      const [only] = await service.findPreview()

      expect(contentBlock.findMany.mock.calls[0][0].where).toBeUndefined()
      expect(only.title).toBe('Never published')
      expect(only.publishedAt).toBeNull()
    })
  })

  describe('preview tokens', () => {
    const secret = 'test-preview-secret'

    beforeEach(() => {
      process.env.CONTENT_PREVIEW_SECRET = secret
    })

    afterEach(() => {
      delete process.env.CONTENT_PREVIEW_SECRET
    })

    it('issues a token that verifies and carries the preview purpose', () => {
      const { token, expiresAt } = service.createPreviewToken()

      const payload = service.verifyPreviewToken(token)

      expect(payload).toMatchObject({ purpose: 'content-preview' })
      expect(new Date(expiresAt).getTime()).toBeGreaterThan(Date.now())
    })

    it('rejects an expired token', () => {
      const token = jwt.sign({ purpose: 'content-preview' }, secret, { expiresIn: -1 })

      expect(() => service.verifyPreviewToken(token)).toThrow(UnauthorizedException)
    })

    it('rejects a tampered token', () => {
      const { token } = service.createPreviewToken()
      const [header, , signature] = token.split('.')
      const payload = Buffer.from(
        JSON.stringify({ purpose: 'content-preview', admin: true }),
      ).toString('base64url')
      const tampered = `${header}.${payload}.${signature}`

      expect(() => service.verifyPreviewToken(tampered)).toThrow(UnauthorizedException)
    })

    it('rejects a token signed for another purpose', () => {
      const token = jwt.sign({ purpose: 'something-else' }, secret, { expiresIn: '15m' })

      expect(() => service.verifyPreviewToken(token)).toThrow(UnauthorizedException)
    })

    it('fails loudly when the secret is missing', () => {
      delete process.env.CONTENT_PREVIEW_SECRET

      expect(() => service.createPreviewToken()).toThrow(
        'CONTENT_PREVIEW_SECRET is not configured',
      )
    })
  })
})
