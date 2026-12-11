import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ContactResolver } from './contact.resolver';
import { ContactService } from './contact.service';

@Module({
  imports: [AuthModule],
  providers: [ContactService, ContactResolver],
  exports: [ContactService],
})
export class ContactModule {}
