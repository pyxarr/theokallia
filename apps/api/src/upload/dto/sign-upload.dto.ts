import { IsString, IsNumber, IsOptional, IsIn } from 'class-validator';

export class SignUploadDto {
  @IsString()
  fileName: string;

  @IsNumber()
  fileSize: number;

  @IsString()
  mimeType: string;

  /** Cloudinary resource type. Defaults to an image upload when omitted. */
  @IsOptional()
  @IsIn(['image', 'video'])
  resourceType?: 'image' | 'video';
}
