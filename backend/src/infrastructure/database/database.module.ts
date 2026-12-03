import { Module } from '@nestjs/common';
import { DatabaseService } from './database.service';
import { RecordsService } from './records.service';
@Module({ providers: [DatabaseService, RecordsService], exports: [DatabaseService, RecordsService] })
export class DatabaseModule {
}
