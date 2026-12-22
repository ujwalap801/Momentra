import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { SecurityModule } from '../security/security.module';

@Module({
  imports: [AuthModule, DatabaseModule, SecurityModule],
  controllers: [ChatController],
  providers: [ChatService],
})
export class ChatModule {}
