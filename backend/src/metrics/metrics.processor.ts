import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Job } from 'bullmq';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { MetricsService } from './metrics.service';
import { PrismaService } from '../prisma/prisma.service';
import { QUEUE_METRICS } from './metrics.constants';

/**
 * Rotina de agregação (Fase 12): o processador faz o recálculo incremental por empresa;
 * o cron só enfileira — o trabalho pesado fica no worker, como o mail.
 */
@Processor(QUEUE_METRICS)
export class MetricsProcessor extends WorkerHost {
  private readonly logger = new Logger(MetricsProcessor.name);

  constructor(
    private readonly service: MetricsService,
    private readonly prisma: PrismaService,
    @InjectQueue(QUEUE_METRICS) private readonly queue: Queue,
  ) {
    super();
  }

  async process(job: Job<{ companyId: string }>): Promise<void> {
    await this.service.refreshCompany(job.data.companyId);
    this.logger.debug(`Metrics agregadas para ${job.data.companyId}`);
  }

  @Cron(CronExpression.EVERY_HOUR)
  async enqueueAll() {
    const companies = await this.prisma.company.findMany({ select: { id: true } });
    const minute = Math.floor(Date.now() / 60_000);
    for (const company of companies) {
      await this.queue
        .add('aggregate', { companyId: company.id }, {
          jobId: `metrics:${company.id}:${minute}`,
          removeOnComplete: 50,
          removeOnFail: 20,
        })
        .catch(() => undefined);
    }
  }
}
