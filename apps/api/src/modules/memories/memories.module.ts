import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { MemoriesController } from './memories.controller';
import { MemoriesService } from './memories.service';
import { VoiceService } from './voice.service';
import { DocumentService } from './document.service';
import { SecurityModule } from '../security/security.module';
@Module({
  imports: [DatabaseModule, AuthModule, SecurityModule],
  controllers: [MemoriesController],
  providers: [MemoriesService, VoiceService, DocumentService],
})
export class MemoriesModule {}
