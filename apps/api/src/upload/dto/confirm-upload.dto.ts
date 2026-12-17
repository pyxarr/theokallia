import { IsString, IsOptional, IsIn, IsBoolean } from 'class-validator'

export class ConfirmUploadDto {
  @IsString()
  publicId: string

  @IsString()
  entityId: string

  @IsString()
  @IsIn(['Product', 'ContentBlock', 'Category'])
  entityType: string

  @IsOptional()
  @IsString()
  altText?: string

  /** Cloudinary resource type. Defaults to an image when omitted. */
  @IsOptional()
  @IsIn(['image', 'video'])
  resourceType?: 'image' | 'video'

  /** True when the asset belongs to an unpublished draft. */
  @IsOptional()
  @IsBoolean()
  draft?: boolean
}
