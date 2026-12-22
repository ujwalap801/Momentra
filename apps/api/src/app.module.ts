import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { AuthModule } from './modules/auth/auth.module';
import { DatabaseModule } from './modules/database/database.module';
import { MemoriesModule } from './modules/memories/memories.module';
import { OutboxDispatcher } from './worker/outbox.dispatcher';
import { ChatModule } from './modules/chat/chat.module';
import { JournalsModule } from './modules/journals/journals.module';
import { SummariesModule } from './modules/summaries/summaries.module';
import { PeopleModule } from './modules/people/people.module';
import { RemindersModule } from './modules/reminders/reminders.module';
import { CalendarModule } from './modules/calendar/calendar.module';
import { SearchController } from './modules/search/search.controller';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    MemoriesModule,
    ChatModule,
    JournalsModule,
    SummariesModule,
    PeopleModule,
    RemindersModule,
    CalendarModule,
  ],
  controllers: [HealthController, SearchController],
  providers: [OutboxDispatcher],
})
export class AppModule {}
