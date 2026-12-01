import { Controller, Get, Post, Query, Param, Res, UploadedFile, UseGuards, UseInterceptors, Body } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Response } from 'express';
import { memoryStorage } from 'multer';
import { TaskImportsService, IMPORT_MAX_BYTES } from './task-imports.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

/**
 * Importação de tarefas (Fases 10/11). A empresa chega pelo fluxo da Fase 3
 * (query `companyId` conferida pelo interceptor global / header X-Company-Id) e o
 * projeto de destino é escolhido na tela (D8) — a planilha nunca decide para onde vai.
 */
@ApiTags('imports')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller('imports/tasks')
export class TaskImportsController {
  constructor(private readonly service: TaskImportsService) {}

  private static readonly upload = FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { fileSize: IMPORT_MAX_BYTES, files: 1 },
  });

  @Get('template')
  @ApiOperation({ summary: 'Modelo de planilha para download (csv | xlsx), cabeçalhos em português' })
  async template(@Query('format') format: 'csv' | 'xlsx' = 'csv', @Res() res: Response) {
    const file = await this.service.template(format === 'xlsx' ? 'xlsx' : 'csv');
    res.setHeader('Content-Type', file.type);
    res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
    return res.send(file.data);
  }

  @Post('preview')
  @UseInterceptors(TaskImportsController.upload)
  @ApiConsumes('multipart/form-data')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Prévia: linhas válidas/recusadas e motivo. Não grava nada' })
  preview(
    @UploadedFile() file: { buffer: Buffer; originalname: string },
    @Query('companyId') companyId: string,
    @Query('projectId') projectId: string,
    @CurrentUser('id') userId: string,
  ) {
    if (!file) throw new Error('Envie o arquivo no campo "file"');
    return this.service.preview(file, companyId, projectId, userId);
  }

  @Post('commit')
  @UseInterceptors(TaskImportsController.upload)
  @ApiConsumes('multipart/form-data')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Importa as linhas válidas numa transação e devolve o recibo (D10)' })
  commit(
    @UploadedFile() file: { buffer: Buffer; originalname: string },
    @Query('companyId') companyId: string,
    @Query('projectId') projectId: string,
    @CurrentUser('id') userId: string,
    @Body('idempotencyKey') idempotencyKey: string,
  ) {
    if (!file) throw new Error('Envie o arquivo no campo "file"');
    return this.service.commit(file, companyId, projectId, userId, idempotencyKey);
  }
}
