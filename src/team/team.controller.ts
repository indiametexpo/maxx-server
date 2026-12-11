import {
  BadRequestException,
  Controller,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  CloudinaryService,
  type CloudinaryUploadResult,
  type UploadedResumeFile,
} from '../cloudinary/cloudinary.service';

@Controller('team')
export class TeamController {
  constructor(private readonly cloudinaryService: CloudinaryService) {}

  @Post('upload-image')
  @UseGuards(AuthGuard('jwt'))
  @UseInterceptors(
    FileInterceptor('image', {
      limits: {
        fileSize: 10 * 1024 * 1024,
      },
    }),
  )
  async uploadTeamImage(
    @UploadedFile() file?: UploadedResumeFile,
  ): Promise<CloudinaryUploadResult> {
    if (!file) {
      throw new BadRequestException(
        'Missing "image" file in multipart form-data upload.',
      );
    }
    return this.cloudinaryService.uploadImage(file, {
      folder: process.env.CLOUDINARY_TEAM_FOLDER || 'maxx-team',
      defaultBaseName: 'team-member',
    });
  }
}
