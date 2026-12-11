import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { NewsController } from './news.controller';
import { NewsResolver } from './news.resolver';
import { NewsService } from './news.service';

@Module({
  imports: [AuthModule],
  controllers: [NewsController],
  providers: [NewsService, NewsResolver],
  exports: [NewsService],
})
export class NewsModule {}
