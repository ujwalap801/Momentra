import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { JournalsController } from './journals.controller';
import { JournalsService } from './journals.service';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [JournalsController],
  providers: [JournalsService],
})
export class JournalsModule {}
