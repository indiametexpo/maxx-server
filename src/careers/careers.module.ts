import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CareersResolver } from './careers.resolver';
import { CareersService } from './careers.service';

@Module({
  imports: [AuthModule],
  providers: [CareersService, CareersResolver],
  exports: [CareersService],
})
export class CareersModule {}
