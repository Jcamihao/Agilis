import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';
import { MetricsProcessor } from './metrics.processor';
import { QUEUE_METRICS } from './metrics.constants';

@Module({
  imports: [BullModule.registerQueue({ name: QUEUE_METRICS })],
  controllers: [MetricsController],
  providers: [MetricsService, MetricsProcessor],
  exports: [MetricsService],
})
export class MetricsModule {}
