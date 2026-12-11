import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import {
  CloudinaryService,
  type CloudinaryUploadResult,
  type UploadedResumeFile,
} from '../cloudinary/cloudinary.service';
import { ApplicationsService } from './applications.service';

@Controller('applications')
export class ApplicationsController {
  constructor(
    private readonly cloudinaryService: CloudinaryService,
    private readonly applicationsService: ApplicationsService,
  ) {}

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

  @Get(':id/resume')
  @UseGuards(AuthGuard('jwt'))
  async downloadResume(
    @Param('id') id: string,
    @Query('download') download: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const application = await this.applicationsService.adminJobApplication(id);
    if (!application) {
      throw new NotFoundException(`Job application with id "${id}" not found`);
    }

    const { buffer, contentType } = await this.cloudinaryService.downloadRawAsset(
      application.resumePublicId,
      application.resumeUrl,
    );

    const safeFileName = (application.resumeFileName || 'resume')
      .replace(/["\\\r\n]/g, '_')
      .trim() || 'resume';
    const dispositionType = download === '1' ? 'attachment' : 'inline';

    res.setHeader(
      'Content-Type',
      application.resumeMimeType || contentType || 'application/octet-stream',
    );
    res.setHeader(
      'Content-Disposition',
      `${dispositionType}; filename="${safeFileName}"`,
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(buffer);
  }
}
