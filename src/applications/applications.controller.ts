import {
  BadRequestException,
  Controller,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  CloudinaryService,
  type CloudinaryUploadResult,
  type UploadedResumeFile,
} from '../cloudinary/cloudinary.service';

@Controller('applications')
export class ApplicationsController {
  constructor(private readonly cloudinaryService: CloudinaryService) {}

  @Post('upload-resume')
  @UseInterceptors(
    FileInterceptor('resume', {
      limits: {
        fileSize: 10 * 1024 * 1024,
      },
    }),
  )
  async uploadResume(
    @UploadedFile() file?: UploadedResumeFile,
  ): Promise<CloudinaryUploadResult> {
    if (!file) {
      throw new BadRequestException(
        'Missing "resume" file in multipart form-data upload.',
      );
    }
    return this.cloudinaryService.uploadResume(file);
  }
}
