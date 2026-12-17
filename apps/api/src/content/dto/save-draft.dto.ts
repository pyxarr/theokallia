import { ApiPropertyOptional, OmitType } from '@nestjs/swagger'
import { IsArray, IsOptional, IsString } from 'class-validator'
import { UpdateContentBlockDto } from './update-content-block.dto'

/**
 * DTO for saving an unpublished draft.
 * Same editable content fields as a live update, minus the identity fields
 * (section/type) that should never change via a draft, plus the ordered list
 * of asset ids that make up the draft's media.
 */
export class SaveDraftDto extends OmitType(UpdateContentBlockDto, [
  'section',
  'type',
] as const) {
  /** Asset ids in display order. New draft assets are included here. */
  @ApiPropertyOptional({ type: [String], example: ['asset_1', 'asset_2'] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  assetIds?: string[]
}
