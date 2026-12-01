import { Module } from '@nestjs/common';
import { TaskImportsController } from './task-imports.controller';
import { TaskImportsService } from './task-imports.service';

@Module({
  controllers: [TaskImportsController],
  providers: [TaskImportsService],
})
export class TaskImportsModule {}
