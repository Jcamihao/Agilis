import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AiService } from './ai.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';

/**
 * v3.17.0: os endpoints que só a tela Assistente IA usava (chat, conversations,
 * summarize, action-plan, bottlenecks, strategic-brief) foram removidos com ela.
 * Fica a medição de custo — instrumento do fundador, sem tela.
 */
@ApiTags('ai')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@Controller('ai')
export class AiController {
  constructor(private readonly service: AiService) {}

  @Get('usage')
  @ApiOperation({ summary: 'Uso de IA agregado por mês (admin): chamadas, chars e tokens estimados' })
  getUsage(@Query('companyId') companyId: string, @CurrentUser('id') userId: string, @Query('months') months?: string) {
    return this.service.getUsage(companyId, userId, Math.min(12, Math.max(1, Number(months) || 3)));
  }
}
