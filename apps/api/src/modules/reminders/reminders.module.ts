import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { RemindersController } from './reminders.controller';
import { RemindersService } from './reminders.service';
import { SecurityModule } from '../security/security.module';

@Module({
  imports: [AuthModule, DatabaseModule, SecurityModule],
  controllers: [RemindersController],
  providers: [RemindersService],
})
export class RemindersModule {}
