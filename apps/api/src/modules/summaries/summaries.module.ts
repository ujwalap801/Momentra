import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { SummariesController } from './summaries.controller';
import { SummariesService } from './summaries.service';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [SummariesController],
  providers: [SummariesService],
})
export class SummariesModule {}
