import { BadRequestException, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { MetricsService } from './metrics.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { QUEUE_METRICS } from './metrics.constants';

@ApiTags('metrics')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller('metrics')
export class MetricsController {
  constructor(
    private readonly service: MetricsService,
    @InjectQueue(QUEUE_METRICS) private readonly queue: Queue,
  ) {}

  @Get('company')
  @ApiOperation({ summary: 'Métricas da empresa (ou das suas, no Modo Geral) — baseline determinístico' })
  company(
    @CurrentUser('id') userId: string,
    @Query('companyId') companyId?: string,
  ) {
    return this.service.companyMetrics(userId, companyId || undefined);
  }

  @Get('project/:projectId')
  @ApiOperation({ summary: 'Métricas de um projeto (recalcula se sujo)' })
  project(@CurrentUser('id') userId: string, @Param('projectId') projectId: string) {
    return this.service.projectMetrics(userId, projectId);
  }

  @Post('refresh')
  @ApiOperation({ summary: 'Enfileira o recálculo incremental da empresa (rotina BullMQ)' })
  async refresh(@Query('companyId') companyId: string) {
    if (!companyId) throw new BadRequestException('companyId é obrigatório para o recálculo enfileirado');
    const job = await this.queue.add('aggregate', { companyId }, {
      jobId: `metrics:${companyId}:${Math.floor(Date.now() / 60_000)}`, // 1 job por minuto/empresa
      removeOnComplete: 50,
      removeOnFail: 20,
    });
    return { queued: true, jobId: job.id };
  }
}
