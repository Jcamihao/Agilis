import { Module } from '@nestjs/common';
import { MlController } from './ml.controller';
import { MlService } from './ml.service';
import { MetricsModule } from '../metrics/metrics.module';
import { AiModule } from '../ai/ai.module';

@Module({
  imports: [MetricsModule, AiModule],
  controllers: [MlController],
  providers: [MlService],
})
export class MlModule {}
