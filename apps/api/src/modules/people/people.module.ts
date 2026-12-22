import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { PeopleController } from './people.controller';
import { PeopleService } from './people.service';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [PeopleController],
  providers: [PeopleService],
})
export class PeopleModule {}
