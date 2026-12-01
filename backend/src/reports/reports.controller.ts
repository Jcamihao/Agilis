import { Controller, Get, Query, Res, UseGuards, DefaultValuePipe, ParseIntPipe } from '@nestjs/common';
import { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

type Format = 'csv' | 'excel' | 'json';

@ApiTags('reports')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly service: ReportsService) {}

  @Get('tasks')
  @ApiOperation({ summary: 'Relatório de tarefas (csv | excel | json; sem companyId = Geral, com a coluna empresa)' })
  async tasks(
    @CurrentUser('id') userId: string,
    @Query('companyId') companyId: string | undefined,
    @Query('format') format: Format = 'json',
    @Query('projectId') projectId?: string,
    @Query('assigneeId') assigneeId?: string,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Res() res?: Response,
  ) {
    const result = await this.service.exportTasks(companyId, userId, format, {
      projectId, assigneeId, status, priority, from, to,
    });
    return this.send(res!, result, format, 'tasks');
  }

  @Get('productivity')
  @ApiOperation({ summary: 'Relatório de produtividade por usuário' })
  async productivity(
    @Query('companyId') companyId: string,
    @Query('format') format: Format = 'json',
    @Query('days', new DefaultValuePipe(30), ParseIntPipe) days: number,
    @Res() res?: Response,
  ) {
    const result = await this.service.exportProductivity(companyId, format, days);
    return this.send(res!, result, format, 'productivity');
  }

  @Get('time-tracking')
  @ApiOperation({ summary: 'Relatório de time tracking e registros de ponto' })
  async timeTracking(
    @Query('companyId') companyId: string,
    @Query('format') format: Format = 'json',
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Res() res?: Response,
  ) {
    const result = await this.service.exportTimeTracking(companyId, format, from, to);
    return this.send(res!, result, format, 'time-tracking');
  }

  private send(res: Response, result: any, format: Format, name: string) {
    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${name}-${Date.now()}.csv"`);
      return res.send('﻿' + result); // BOM for Excel UTF-8
    }

    if (format === 'excel') {
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${name}-${Date.now()}.xlsx"`);
      return res.send(result);
    }

    return res.json({ success: true, data: result });
  }
}
