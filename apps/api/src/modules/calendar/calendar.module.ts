import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import {
  ActionsController,
  CalendarEventsController,
  CalendarIntegrationController,
} from './calendar.controller';
import { CalendarService } from './calendar.service';
import { SecurityModule } from '../security/security.module';

@Module({
  imports: [AuthModule, DatabaseModule, SecurityModule],
  controllers: [
    ActionsController,
    CalendarEventsController,
    CalendarIntegrationController,
  ],
  providers: [CalendarService],
  exports: [CalendarService],
})
export class CalendarModule {}
